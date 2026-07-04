terraform {
  required_version = ">= 1.7"
  required_providers {
    kubernetes = {
      source  = "hashicorp/kubernetes"
      version = "~> 2.30"
    }
    helm = {
      source  = "hashicorp/helm"
      version = "~> 2.14"
    }
    vault = {
      source  = "hashicorp/vault"
      version = "~> 4.3"
    }
  }
  
  backend "s3" {
    bucket = "mir-terraform-state"
    key    = "production/terraform.tfstate"
    region = "us-east-1"
  }
}

provider "kubernetes" {
  config_path = "~/.kube/config"
}

provider "helm" {
  kubernetes {
    config_path = "~/.kube/config"
  }
}

# Core infrastructure via Helm charts
resource "helm_release" "postgres" {
  name       = "mir-postgres"
  repository = "https://charts.bitnami.com/bitnami"
  chart      = "postgresql"
  version    = "15.5.0"
  namespace  = "mir"
  
  set {
    name  = "auth.username"
    value = "mir"
  }
  set {
    name  = "auth.database"
    value = "mir"
  }
  set {
    name  = "primary.persistence.size"
    value = "50Gi"
  }
}

resource "helm_release" "redis" {
  name       = "mir-redis"
  repository = "https://charts.bitnami.com/bitnami"
  chart      = "redis"
  version    = "19.5.0"
  namespace  = "mir"
  
  set {
    name  = "architecture"
    value = "standalone"
  }
  set {
    name  = "auth.enabled"
    value = "false"
  }
}

resource "helm_release" "mongodb" {
  name       = "mir-mongodb"
  repository = "https://charts.bitnami.com/bitnami"
  chart      = "mongodb"
  version    = "15.6.0"
  namespace  = "mir"
  
  set {
    name  = "architecture"
    value = "replicaset"
  }
}

# Outputs
output "postgres_host" {
  value = "${helm_release.postgres.name}-postgresql.mir.svc.cluster.local"
}

output "redis_host" {
  value = "${helm_release.redis.name}-master.mir.svc.cluster.local"
}
