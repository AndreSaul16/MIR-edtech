# HashiCorp Vault Configuration for MIR
# Manages: JWT RS256 keys, DB credentials, API keys, SMTP credentials

# Enable required secrets engines
vault secrets enable -path=mir-kv kv-v2
vault secrets enable pki

# PKI engine for JWT RS256 certificates
vault write pki/root/generate/internal \
    common_name=mir.education \
    ttl=87600h

vault write pki/roles/mir-auth \
    allowed_domains=mir.education \
    allow_subdomains=true \
    max_ttl=8760h \
    key_type=rsa \
    key_bits=2048

# Database credentials
vault kv put mir-kv/database \
    postgres_url="postgresql+asyncpg://mir:$(openssl rand -hex 16)@postgres:5432/mir" \
    mongodb_url="mongodb://mir:$(openssl rand -hex 16)@mongodb:27017" \
    redis_password="$(openssl rand -hex 16)"

# JWT keys (rotated every 90 days)
vault kv put mir-kv/jwt \
    private_key=@/etc/mir/secrets/private.pem \
    public_key=@/etc/mir/secrets/public.pem

# SMTP credentials for notification service
vault kv put mir-kv/smtp \
    host="smtp.resend.com" \
    port="587" \
    username="mir-notifications" \
    password="$(openssl rand -hex 16)"

# OpenAI API key for NLI service
vault kv put mir-kv/llm \
    openai_api_key="sk-..." \
    model="gpt-4o-mini"

# Kubernetes auth method
vault auth enable kubernetes

vault write auth/kubernetes/config \
    kubernetes_host="https://kubernetes.default.svc" \
    kubernetes_ca_cert=@/var/run/secrets/kubernetes.io/serviceaccount/ca.crt \
    token_reviewer_jwt=@/var/run/secrets/kubernetes.io/serviceaccount/token

# Policy for MIR services
vault policy write mir-service - <<EOF
path "mir-kv/data/database" {
  capabilities = ["read"]
}
path "mir-kv/data/jwt" {
  capabilities = ["read"]
}
path "mir-kv/data/smtp" {
  capabilities = ["read"]
}
path "mir-kv/data/llm" {
  capabilities = ["read"]
}
path "pki/issue/mir-auth" {
  capabilities = ["create", "update"]
}
EOF

# Bind K8s service account to policy
vault write auth/kubernetes/role/mir-backend \
    bound_service_account_names=mir-vault-auth \
    bound_service_account_namespaces=mir \
    policies=mir-service \
    ttl=1h

echo "Vault configuration complete. Secrets stored at mir-kv/"
