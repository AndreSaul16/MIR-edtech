-- ============================================================================
-- Migración 000002 — Tablas propias de los microservicios (centralización)
--
-- Antes, cada servicio creaba sus tablas con SQLAlchemy create_all al arrancar
-- (autogestión). Esta migración las centraliza como DDL versionado, generado
-- desde la metadata SQLAlchemy real de cada servicio (dialecto PostgreSQL) para
-- garantizar coherencia con los modelos. Todas son CREATE TABLE IF NOT EXISTS,
-- así que conviven con los create_all idempotentes de los servicios.
--
-- NOTA de deriva: analytics-svc redefine `responses` y `fatigue_signals`, que ya
-- pertenecen a la migración base 000001; se omiten aquí (000001 es la fuente de
-- verdad para esas tablas).
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS vector;

-- ===== study-svc =====
CREATE TABLE IF NOT EXISTS answers (
	id VARCHAR NOT NULL, 
	user_id VARCHAR NOT NULL, 
	exam_id VARCHAR NOT NULL, 
	item_id VARCHAR NOT NULL, 
	skill_id VARCHAR, 
	selected_answer VARCHAR, 
	is_correct BOOLEAN, 
	response_time_ms INTEGER, 
	fsrs_rating INTEGER, 
	stability FLOAT, 
	difficulty FLOAT, 
	retrievability FLOAT, 
	mastery_probability FLOAT, 
	updated_ability FLOAT, 
	next_review TIMESTAMP WITHOUT TIME ZONE, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS exam_items (
	id VARCHAR NOT NULL, 
	exam_id VARCHAR NOT NULL, 
	question_id VARCHAR NOT NULL, 
	position INTEGER, 
	topic VARCHAR NOT NULL, 
	difficulty FLOAT, 
	discrimination FLOAT, 
	guessing FLOAT, 
	inattention FLOAT, 
	question_type VARCHAR, 
	stem TEXT NOT NULL, 
	options JSON, 
	correct_answer VARCHAR NOT NULL, 
	explanation TEXT, 
	answered BOOLEAN, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS exams (
	id VARCHAR NOT NULL, 
	user_id VARCHAR NOT NULL, 
	mode VARCHAR NOT NULL, 
	status VARCHAR NOT NULL, 
	topics JSON, 
	num_questions INTEGER, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	updated_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id)
);
-- ===== progress-svc =====
CREATE TABLE IF NOT EXISTS study_sessions (
	id VARCHAR NOT NULL, 
	user_id VARCHAR NOT NULL, 
	topic VARCHAR NOT NULL, 
	questions_seen INTEGER, 
	questions_correct INTEGER, 
	session_duration_seconds INTEGER, 
	mode VARCHAR, 
	started_at TIMESTAMP WITHOUT TIME ZONE, 
	ended_at TIMESTAMP WITHOUT TIME ZONE, 
	fatigue_detected INTEGER, 
	PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS user_progress (
	id VARCHAR NOT NULL, 
	user_id VARCHAR NOT NULL, 
	topic VARCHAR NOT NULL, 
	skill_id VARCHAR NOT NULL, 
	questions_attempted INTEGER, 
	questions_correct INTEGER, 
	total_time_spent_seconds INTEGER, 
	current_ability FLOAT, 
	mastery_probability FLOAT, 
	streak_count INTEGER, 
	last_activity_at TIMESTAMP WITHOUT TIME ZONE, 
	metadata JSON, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	updated_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id)
);
-- ===== gamification-svc =====
CREATE TABLE IF NOT EXISTS gamification_daily_activity (
	id VARCHAR NOT NULL, 
	user_id VARCHAR NOT NULL, 
	activity_date VARCHAR NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_user_activity_date UNIQUE (user_id, activity_date)
);
CREATE TABLE IF NOT EXISTS gamification_profiles (
	id VARCHAR NOT NULL, 
	user_id VARCHAR NOT NULL, 
	total_xp INTEGER, 
	current_level INTEGER, 
	streak_days INTEGER, 
	current_streak INTEGER, 
	badges JSON, 
	topics_studied INTEGER, 
	perfect_sessions INTEGER, 
	speed_answers INTEGER, 
	last_activity_date VARCHAR, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	updated_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id)
);
-- ===== tutor-svc =====
CREATE TABLE IF NOT EXISTS rag_sources (
	id VARCHAR NOT NULL, 
	title VARCHAR NOT NULL, 
	source_type VARCHAR NOT NULL, 
	url VARCHAR, 
	publisher VARCHAR, 
	year INTEGER, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS tutor_conversations (
	id VARCHAR NOT NULL, 
	user_id VARCHAR NOT NULL, 
	title VARCHAR, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	updated_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS rag_chunks (
	id VARCHAR NOT NULL, 
	source_id VARCHAR NOT NULL, 
	title VARCHAR NOT NULL, 
	content TEXT NOT NULL, 
	chunk_index INTEGER, 
	embedding JSON, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(source_id) REFERENCES rag_sources (id)
);
CREATE TABLE IF NOT EXISTS tutor_messages (
	id VARCHAR NOT NULL, 
	conversation_id VARCHAR NOT NULL, 
	role VARCHAR NOT NULL, 
	content TEXT NOT NULL, 
	citations JSON, 
	follow_ups JSON, 
	nli_verified BOOLEAN, 
	nli_score VARCHAR, 
	is_medical BOOLEAN, 
	provider VARCHAR, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(conversation_id) REFERENCES tutor_conversations (id)
);
CREATE TABLE IF NOT EXISTS tutor_feedback (
	id VARCHAR NOT NULL, 
	message_id VARCHAR NOT NULL, 
	rating INTEGER NOT NULL, 
	comment TEXT, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(message_id) REFERENCES tutor_messages (id)
);
-- ===== billing-svc =====
CREATE TABLE IF NOT EXISTS subscriptions (
	id VARCHAR NOT NULL, 
	user_id VARCHAR NOT NULL, 
	status VARCHAR NOT NULL, 
	stripe_customer_id VARCHAR, 
	stripe_subscription_id VARCHAR, 
	current_period_start TIMESTAMP WITHOUT TIME ZONE, 
	current_period_end TIMESTAMP WITHOUT TIME ZONE, 
	questions_used INTEGER, 
	questions_limit INTEGER, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	updated_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS usage_records (
	id VARCHAR NOT NULL, 
	user_id VARCHAR NOT NULL, 
	questions_delta INTEGER, 
	recorded_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id)
);
-- ===== notification-svc =====
CREATE TABLE IF NOT EXISTS notification_preferences (
	user_id VARCHAR NOT NULL, 
	channels JSON, 
	quiet_hours_start VARCHAR, 
	quiet_hours_end VARCHAR, 
	streak_reminders BOOLEAN, 
	xp_milestones BOOLEAN, 
	study_reminders BOOLEAN, 
	PRIMARY KEY (user_id)
);
CREATE TABLE IF NOT EXISTS notifications (
	id VARCHAR NOT NULL, 
	user_id VARCHAR NOT NULL, 
	type VARCHAR NOT NULL, 
	title VARCHAR NOT NULL, 
	body VARCHAR NOT NULL, 
	priority VARCHAR NOT NULL, 
	channels JSON, 
	read BOOLEAN NOT NULL, 
	created_at VARCHAR NOT NULL, 
	metadata JSON, 
	PRIMARY KEY (id)
);
-- ===== social-svc =====
CREATE TABLE IF NOT EXISTS forum_replies (
	id VARCHAR NOT NULL, 
	thread_id VARCHAR NOT NULL, 
	author_id VARCHAR NOT NULL, 
	body VARCHAR NOT NULL, 
	votes INTEGER, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS forum_threads (
	id VARCHAR NOT NULL, 
	title VARCHAR NOT NULL, 
	body VARCHAR NOT NULL, 
	author_id VARCHAR NOT NULL, 
	specialty VARCHAR, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS group_goals (
	id VARCHAR NOT NULL, 
	group_id VARCHAR NOT NULL, 
	title VARCHAR NOT NULL, 
	target_value INTEGER NOT NULL, 
	contributions JSON, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS group_memberships (
	id VARCHAR NOT NULL, 
	group_id VARCHAR NOT NULL, 
	user_id VARCHAR NOT NULL, 
	role VARCHAR, 
	joined_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS group_messages (
	id VARCHAR NOT NULL, 
	group_id VARCHAR NOT NULL, 
	user_id VARCHAR NOT NULL, 
	body VARCHAR NOT NULL, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS study_groups (
	id VARCHAR NOT NULL, 
	name VARCHAR NOT NULL, 
	description VARCHAR, 
	owner_id VARCHAR NOT NULL, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id)
);
-- ===== search-svc =====
CREATE TABLE IF NOT EXISTS searchable_items (
	id VARCHAR NOT NULL, 
	item_id VARCHAR NOT NULL, 
	specialty VARCHAR NOT NULL, 
	difficulty VARCHAR NOT NULL, 
	source VARCHAR, 
	stem VARCHAR NOT NULL, 
	tags JSON, 
	indexed_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS user_activity (
	id VARCHAR NOT NULL, 
	user_id VARCHAR NOT NULL, 
	item_id VARCHAR NOT NULL, 
	specialty VARCHAR, 
	last_seen_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id)
);
-- ===== media-svc =====
CREATE TABLE IF NOT EXISTS media_assets (
	id VARCHAR NOT NULL, 
	item_id VARCHAR NOT NULL, 
	kind VARCHAR NOT NULL, 
	status VARCHAR NOT NULL, 
	url VARCHAR NOT NULL, 
	content_type VARCHAR, 
	bytes INTEGER, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id)
);
-- ===== path-svc =====
CREATE TABLE IF NOT EXISTS learning_paths (
	id VARCHAR NOT NULL, 
	title VARCHAR NOT NULL, 
	specialty VARCHAR NOT NULL, 
	description VARCHAR, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	updated_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS learning_path_modules (
	id VARCHAR NOT NULL, 
	path_id VARCHAR NOT NULL, 
	title VARCHAR NOT NULL, 
	concept_tags JSON, 
	prerequisites JSON, 
	estimated_minutes INTEGER, 
	order_index INTEGER, 
	PRIMARY KEY (id), 
	FOREIGN KEY(path_id) REFERENCES learning_paths (id)
);
CREATE TABLE IF NOT EXISTS user_path_progress (
	id VARCHAR NOT NULL, 
	user_id VARCHAR NOT NULL, 
	path_id VARCHAR NOT NULL, 
	completed_modules JSON, 
	enrolled_at TIMESTAMP WITHOUT TIME ZONE, 
	updated_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(path_id) REFERENCES learning_paths (id)
);
CREATE TABLE IF NOT EXISTS learning_path_items (
	id VARCHAR NOT NULL, 
	module_id VARCHAR NOT NULL, 
	item_id VARCHAR NOT NULL, 
	order_index INTEGER, 
	PRIMARY KEY (id), 
	FOREIGN KEY(module_id) REFERENCES learning_path_modules (id)
);
-- ===== calibration-svc =====
CREATE TABLE IF NOT EXISTS calibration_history (
	id VARCHAR NOT NULL, 
	item_id VARCHAR NOT NULL, 
	a FLOAT, 
	b FLOAT, 
	c FLOAT, 
	d FLOAT, 
	n_responses INTEGER, 
	state VARCHAR, 
	delta_b FLOAT, 
	drift INTEGER, 
	run_id VARCHAR, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS item_calibration (
	item_id VARCHAR NOT NULL, 
	a FLOAT, 
	b FLOAT, 
	c FLOAT, 
	d FLOAT, 
	n_responses INTEGER, 
	state VARCHAR, 
	updated_at TIMESTAMP WITHOUT TIME ZONE, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (item_id)
);
-- ===== recommendation-svc =====
CREATE TABLE IF NOT EXISTS item_features (
	item_id VARCHAR NOT NULL, 
	specialty VARCHAR, 
	concept_tags JSON, 
	difficulty FLOAT, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	updated_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (item_id)
);
CREATE TABLE IF NOT EXISTS user_signals (
	id VARCHAR NOT NULL, 
	user_id VARCHAR NOT NULL, 
	item_id VARCHAR NOT NULL, 
	specialty VARCHAR, 
	concept_tags JSON, 
	correct BOOLEAN, 
	response_time_ms INTEGER, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id)
);
-- ===== question-bank-svc =====
CREATE TABLE IF NOT EXISTS questions (
	id VARCHAR NOT NULL, 
	topic VARCHAR NOT NULL, 
	subtopic VARCHAR, 
	difficulty FLOAT, 
	discrimination FLOAT, 
	question_type VARCHAR NOT NULL, 
	stem TEXT NOT NULL, 
	options JSON, 
	correct_answer VARCHAR NOT NULL, 
	explanation TEXT, 
	hints JSON, 
	tags VARCHAR[], 
	estimated_time_seconds INTEGER, 
	is_active BOOLEAN, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	updated_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id)
);
-- ===== virtual-patient-svc =====
CREATE TABLE IF NOT EXISTS clinical_cases (
	id VARCHAR NOT NULL, 
	title VARCHAR NOT NULL, 
	specialty VARCHAR NOT NULL, 
	difficulty VARCHAR NOT NULL, 
	demographics VARCHAR NOT NULL, 
	chief_complaint VARCHAR NOT NULL, 
	history VARCHAR NOT NULL, 
	personality VARCHAR NOT NULL, 
	anamnesis_qa JSON, 
	key_questions JSON, 
	exploration_findings JSON, 
	key_explorations JSON, 
	test_results JSON, 
	key_tests JSON, 
	correct_diagnosis VARCHAR NOT NULL, 
	diagnosis_keywords JSON, 
	differential JSON, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id)
);
CREATE TABLE IF NOT EXISTS vsp_sessions (
	id VARCHAR NOT NULL, 
	case_id VARCHAR NOT NULL, 
	user_id VARCHAR NOT NULL, 
	current_state VARCHAR NOT NULL, 
	transcript JSON, 
	progress JSON, 
	score FLOAT, 
	report JSON, 
	started_at TIMESTAMP WITHOUT TIME ZONE, 
	completed_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(case_id) REFERENCES clinical_cases (id)
);
CREATE TABLE IF NOT EXISTS vsp_turns (
	id VARCHAR NOT NULL, 
	session_id VARCHAR NOT NULL, 
	turn_index INTEGER NOT NULL, 
	state VARCHAR NOT NULL, 
	student_type VARCHAR NOT NULL, 
	student_text VARCHAR NOT NULL, 
	responder VARCHAR NOT NULL, 
	response_text VARCHAR NOT NULL, 
	created_at TIMESTAMP WITHOUT TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(session_id) REFERENCES vsp_sessions (id)
);

-- ===== tutor-svc (pgvector store) =====
CREATE TABLE IF NOT EXISTS rag_embeddings (
	chunk_id TEXT NOT NULL,
	embedding vector(768) NOT NULL,
	PRIMARY KEY (chunk_id)
);
CREATE INDEX IF NOT EXISTS rag_embeddings_cos_idx ON rag_embeddings USING hnsw (embedding vector_cosine_ops);
