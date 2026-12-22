/*
 Navicat Premium Dump SQL

 Source Server         : vivy
 Source Server Type    : PostgreSQL
 Source Server Version : 170011 (170011)
 Source Host           : localhost:5432
 Source Catalog        : vivy_ai
 Source Schema         : public

 Target Server Type    : PostgreSQL
 Target Server Version : 170011 (170011)
 File Encoding         : 65001

 Date: 28/11/2026 14:33:07
*/

-- ----------------------------
-- Table structure for ai_chat_model
-- ----------------------------
DROP TABLE IF EXISTS "public"."ai_chat_model";
CREATE TABLE "public"."ai_chat_model" (
  "id" varchar(36) COLLATE "pg_catalog"."default" NOT NULL,
  "provider" varchar(30) COLLATE "pg_catalog"."default" NOT NULL,
  "vendor" varchar(100) COLLATE "pg_catalog"."default" NOT NULL,
  "model_name" varchar(100) COLLATE "pg_catalog"."default" NOT NULL,
  "model_code" varchar(100) COLLATE "pg_catalog"."default" NOT NULL,
  "base_url" varchar(2048) COLLATE "pg_catalog"."default" NOT NULL,
  "secret_key" varchar(256) COLLATE "pg_catalog"."default" NOT NULL,
  "status" varchar(1) COLLATE "pg_catalog"."default" NOT NULL DEFAULT '1'::character varying,
  "create_by" varchar(50) COLLATE "pg_catalog"."default",
  "create_time" timestamp(6) NOT NULL DEFAULT now(),
  "update_by" varchar(50) COLLATE "pg_catalog"."default",
  "update_time" timestamp(6) NOT NULL DEFAULT now()
);

ALTER TABLE "public"."ai_chat_model" OWNER TO "postgres";
COMMENT ON COLUMN "public"."ai_chat_model"."id" IS '模型配置ID';
COMMENT ON COLUMN "public"."ai_chat_model"."provider" IS '模型适配器';
COMMENT ON COLUMN "public"."ai_chat_model"."vendor" IS '模型来源';
COMMENT ON COLUMN "public"."ai_chat_model"."model_name" IS '模型显示名称';
COMMENT ON COLUMN "public"."ai_chat_model"."model_code" IS '模型调用标识';
COMMENT ON COLUMN "public"."ai_chat_model"."base_url" IS '模型服务地址';
COMMENT ON COLUMN "public"."ai_chat_model"."secret_key" IS '模型接口密钥';
COMMENT ON COLUMN "public"."ai_chat_model"."status" IS '状态（0启用 1停用）';
COMMENT ON COLUMN "public"."ai_chat_model"."create_by" IS '创建者';
COMMENT ON COLUMN "public"."ai_chat_model"."create_time" IS '创建时间';
COMMENT ON COLUMN "public"."ai_chat_model"."update_by" IS '更新者';
COMMENT ON COLUMN "public"."ai_chat_model"."update_time" IS '更新时间';

-- ----------------------------
-- Indexes structure for table ai_chat_model
-- ----------------------------
CREATE INDEX "idx_ai_chat_model_status_provider" ON "public"."ai_chat_model" USING btree (
  "status" COLLATE "pg_catalog"."default" "pg_catalog"."text_ops" ASC NULLS LAST,
  "provider" COLLATE "pg_catalog"."default" "pg_catalog"."text_ops" ASC NULLS LAST
);

-- ----------------------------
-- Primary Key structure for table ai_chat_model
-- ----------------------------
ALTER TABLE "public"."ai_chat_model" ADD CONSTRAINT "ai_chat_model_pkey" PRIMARY KEY ("id");

-- ----------------------------
-- Table structure for ai_chat_session
-- ----------------------------
DROP TABLE IF EXISTS "public"."ai_chat_session";
CREATE TABLE "public"."ai_chat_session" (
  "create_time" timestamp(6) NOT NULL DEFAULT now(),
  "update_time" timestamp(6) NOT NULL DEFAULT now(),
  "id" varchar(36) COLLATE "pg_catalog"."default" NOT NULL,
  "user_id" varchar(36) COLLATE "pg_catalog"."default" NOT NULL,
  "title" varchar(100) COLLATE "pg_catalog"."default" NOT NULL DEFAULT '新对话'::character varying,
  "deleted" bool NOT NULL DEFAULT false,
  "last_message_at" timestamp(6),
  "checkpoint_id" varchar(100) COLLATE "pg_catalog"."default"
);

ALTER TABLE "public"."ai_chat_session" OWNER TO "postgres";
COMMENT ON COLUMN "public"."ai_chat_session"."create_time" IS '创建时间';
COMMENT ON COLUMN "public"."ai_chat_session"."update_time" IS '更新时间';
COMMENT ON COLUMN "public"."ai_chat_session"."id" IS '会话ID';
COMMENT ON COLUMN "public"."ai_chat_session"."user_id" IS '系统用户ID';
COMMENT ON COLUMN "public"."ai_chat_session"."title" IS '会话标题';
COMMENT ON COLUMN "public"."ai_chat_session"."deleted" IS '是否删除';
COMMENT ON COLUMN "public"."ai_chat_session"."last_message_at" IS '最近消息时间';
COMMENT ON COLUMN "public"."ai_chat_session"."checkpoint_id" IS '最后成功检查点';

-- ----------------------------
-- Indexes structure for table ai_chat_session
-- ----------------------------
CREATE INDEX "idx_ai_chat_session_owner" ON "public"."ai_chat_session" USING btree (
  "user_id" COLLATE "pg_catalog"."default" "pg_catalog"."text_ops" ASC NULLS LAST,
  "deleted" "pg_catalog"."bool_ops" ASC NULLS LAST
);

-- ----------------------------
-- Primary Key structure for table ai_chat_session
-- ----------------------------
ALTER TABLE "public"."ai_chat_session" ADD CONSTRAINT "PK_c1bffbc812a20443f906e36786b" PRIMARY KEY ("id");

-- ----------------------------
-- Table structure for ai_chat_message
-- ----------------------------
DROP TABLE IF EXISTS "public"."ai_chat_message";
CREATE TABLE "public"."ai_chat_message" (
  "create_time" timestamp(6) NOT NULL DEFAULT now(),
  "update_time" timestamp(6) NOT NULL DEFAULT now(),
  "id" varchar(36) COLLATE "pg_catalog"."default" NOT NULL,
  "session_id" varchar(36) COLLATE "pg_catalog"."default" NOT NULL,
  "run_id" varchar(36) COLLATE "pg_catalog"."default",
  "sequence" int4 NOT NULL,
  "role" varchar(20) COLLATE "pg_catalog"."default" NOT NULL,
  "parts" jsonb NOT NULL DEFAULT '[]'::jsonb,
  "status" varchar(20) COLLATE "pg_catalog"."default" NOT NULL,
  "error" text COLLATE "pg_catalog"."default"
);

ALTER TABLE "public"."ai_chat_message" OWNER TO "postgres";
COMMENT ON COLUMN "public"."ai_chat_message"."create_time" IS '创建时间';
COMMENT ON COLUMN "public"."ai_chat_message"."update_time" IS '更新时间';
COMMENT ON COLUMN "public"."ai_chat_message"."id" IS '消息ID';
COMMENT ON COLUMN "public"."ai_chat_message"."session_id" IS '会话ID';
COMMENT ON COLUMN "public"."ai_chat_message"."run_id" IS '运行ID';
COMMENT ON COLUMN "public"."ai_chat_message"."sequence" IS '消息序号';
COMMENT ON COLUMN "public"."ai_chat_message"."role" IS '消息角色';
COMMENT ON COLUMN "public"."ai_chat_message"."parts" IS '有序消息内容';
COMMENT ON COLUMN "public"."ai_chat_message"."status" IS '消息状态';
COMMENT ON COLUMN "public"."ai_chat_message"."error" IS '错误信息';

-- ----------------------------
-- Indexes structure for table ai_chat_message
-- ----------------------------
CREATE UNIQUE INDEX "uq_ai_chat_message_sequence" ON "public"."ai_chat_message" USING btree (
  "session_id" COLLATE "pg_catalog"."default" "pg_catalog"."text_ops" ASC NULLS LAST,
  "sequence" "pg_catalog"."int4_ops" ASC NULLS LAST
);

-- ----------------------------
-- Primary Key structure for table ai_chat_message
-- ----------------------------
ALTER TABLE "public"."ai_chat_message" ADD CONSTRAINT "PK_55019f66ea41b836f50c5aaf2b3" PRIMARY KEY ("id");

-- ----------------------------
-- Table structure for ai_chat_run
-- ----------------------------
DROP TABLE IF EXISTS "public"."ai_chat_run";
CREATE TABLE "public"."ai_chat_run" (
  "create_time" timestamp(6) NOT NULL DEFAULT now(),
  "update_time" timestamp(6) NOT NULL DEFAULT now(),
  "id" varchar(36) COLLATE "pg_catalog"."default" NOT NULL,
  "session_id" varchar(36) COLLATE "pg_catalog"."default" NOT NULL,
  "client_request_id" varchar(36) COLLATE "pg_catalog"."default" NOT NULL,
  "model_id" varchar(36) COLLATE "pg_catalog"."default",
  "user_message_id" varchar(36) COLLATE "pg_catalog"."default" NOT NULL,
  "assistant_message_id" varchar(36) COLLATE "pg_catalog"."default" NOT NULL,
  "retry_of" varchar(36) COLLATE "pg_catalog"."default",
  "status" varchar(20) COLLATE "pg_catalog"."default" NOT NULL,
  "context" jsonb NOT NULL,
  "base_checkpoint_id" varchar(100) COLLATE "pg_catalog"."default",
  "interrupt" jsonb,
  "cancel_requested_at" timestamp(6),
  "finished_at" timestamp(6),
  "usage" jsonb,
  "error" text COLLATE "pg_catalog"."default"
);

ALTER TABLE "public"."ai_chat_run" OWNER TO "postgres";
COMMENT ON COLUMN "public"."ai_chat_run"."create_time" IS '创建时间';
COMMENT ON COLUMN "public"."ai_chat_run"."update_time" IS '更新时间';
COMMENT ON COLUMN "public"."ai_chat_run"."id" IS '运行ID';
COMMENT ON COLUMN "public"."ai_chat_run"."session_id" IS '会话ID';
COMMENT ON COLUMN "public"."ai_chat_run"."client_request_id" IS '幂等请求ID';
COMMENT ON COLUMN "public"."ai_chat_run"."model_id" IS '模型ID';
COMMENT ON COLUMN "public"."ai_chat_run"."user_message_id" IS '用户消息ID';
COMMENT ON COLUMN "public"."ai_chat_run"."assistant_message_id" IS '助手消息ID';
COMMENT ON COLUMN "public"."ai_chat_run"."retry_of" IS '重试来源';
COMMENT ON COLUMN "public"."ai_chat_run"."status" IS '运行状态';
COMMENT ON COLUMN "public"."ai_chat_run"."context" IS '冻结的执行上下文';
COMMENT ON COLUMN "public"."ai_chat_run"."base_checkpoint_id" IS '本轮起点检查点';
COMMENT ON COLUMN "public"."ai_chat_run"."interrupt" IS '待用户处理的中断现场';
COMMENT ON COLUMN "public"."ai_chat_run"."cancel_requested_at" IS '取消请求时间';
COMMENT ON COLUMN "public"."ai_chat_run"."finished_at" IS '结束时间';
COMMENT ON COLUMN "public"."ai_chat_run"."usage" IS '模型用量';
COMMENT ON COLUMN "public"."ai_chat_run"."error" IS '错误信息';

-- ----------------------------
-- Indexes structure for table ai_chat_run
-- ----------------------------
CREATE INDEX "idx_ai_chat_run_create_time" ON "public"."ai_chat_run" USING btree (
  "create_time" "pg_catalog"."timestamp_ops" ASC NULLS LAST
);
CREATE UNIQUE INDEX "uq_ai_chat_run_request" ON "public"."ai_chat_run" USING btree (
  "session_id" COLLATE "pg_catalog"."default" "pg_catalog"."text_ops" ASC NULLS LAST,
  "client_request_id" COLLATE "pg_catalog"."default" "pg_catalog"."text_ops" ASC NULLS LAST
);
CREATE UNIQUE INDEX "uq_ai_chat_run_running" ON "public"."ai_chat_run" USING btree (
  "session_id" COLLATE "pg_catalog"."default" "pg_catalog"."text_ops" ASC NULLS LAST
) WHERE status = 'running' OR interrupt IS NOT NULL;

-- ----------------------------
-- Primary Key structure for table ai_chat_run
-- ----------------------------
ALTER TABLE "public"."ai_chat_run" ADD CONSTRAINT "PK_be5ff556cb2835b67560469bf21" PRIMARY KEY ("id");

-- ----------------------------
-- Table structure for ai_knowledge_document
-- ----------------------------
DROP TABLE IF EXISTS "public"."ai_knowledge_document";
CREATE TABLE "public"."ai_knowledge_document" (
  "id" uuid NOT NULL,
  "title" varchar(200) COLLATE "pg_catalog"."default" NOT NULL,
  "content" text COLLATE "pg_catalog"."default" NOT NULL,
  "status" varchar(12) COLLATE "pg_catalog"."default" NOT NULL DEFAULT 'pending'::character varying,
  "create_time" timestamp(6) NOT NULL DEFAULT now(),
  "update_time" timestamp(6) NOT NULL DEFAULT now(),
  "parent_id" uuid
);

ALTER TABLE "public"."ai_knowledge_document" OWNER TO "postgres";
COMMENT ON COLUMN "public"."ai_knowledge_document"."id" IS '文档ID';
COMMENT ON COLUMN "public"."ai_knowledge_document"."title" IS '文档标题';
COMMENT ON COLUMN "public"."ai_knowledge_document"."content" IS '文档原文';
COMMENT ON COLUMN "public"."ai_knowledge_document"."status" IS '索引状态';
COMMENT ON COLUMN "public"."ai_knowledge_document"."create_time" IS '创建时间';
COMMENT ON COLUMN "public"."ai_knowledge_document"."update_time" IS '更新时间';
COMMENT ON COLUMN "public"."ai_knowledge_document"."parent_id" IS '父文档ID';

-- ----------------------------
-- Indexes structure for table ai_knowledge_document
-- ----------------------------
CREATE INDEX "idx_ai_knowledge_document_list" ON "public"."ai_knowledge_document" USING btree (
  "create_time" "pg_catalog"."timestamp_ops" ASC NULLS LAST,
  "id" "pg_catalog"."uuid_ops" ASC NULLS LAST
);
CREATE INDEX "idx_ai_knowledge_document_parent" ON "public"."ai_knowledge_document" USING btree (
  "parent_id" "pg_catalog"."uuid_ops" ASC NULLS LAST
);
CREATE INDEX "idx_ai_knowledge_document_queue" ON "public"."ai_knowledge_document" USING btree (
  "update_time" "pg_catalog"."timestamp_ops" ASC NULLS LAST,
  "id" "pg_catalog"."uuid_ops" ASC NULLS LAST
) WHERE status::text = 'pending'::text;

-- ----------------------------
-- Primary Key structure for table ai_knowledge_document
-- ----------------------------
ALTER TABLE "public"."ai_knowledge_document" ADD CONSTRAINT "ai_knowledge_document_pkey" PRIMARY KEY ("id");

-- ----------------------------
-- Table structure for ai_knowledge_chunk
-- ----------------------------
DROP TABLE IF EXISTS "public"."ai_knowledge_chunk";
CREATE TABLE "public"."ai_knowledge_chunk" (
  "id" uuid NOT NULL,
  "document_id" uuid NOT NULL,
  "ordinal" int4 NOT NULL,
  "heading" text COLLATE "pg_catalog"."default",
  "content" text COLLATE "pg_catalog"."default" NOT NULL
);

ALTER TABLE "public"."ai_knowledge_chunk" OWNER TO "postgres";
COMMENT ON COLUMN "public"."ai_knowledge_chunk"."id" IS '片段和向量共用的ID';
COMMENT ON COLUMN "public"."ai_knowledge_chunk"."document_id" IS '文档ID';
COMMENT ON COLUMN "public"."ai_knowledge_chunk"."ordinal" IS '片段顺序';
COMMENT ON COLUMN "public"."ai_knowledge_chunk"."heading" IS '标题路径';
COMMENT ON COLUMN "public"."ai_knowledge_chunk"."content" IS '片段正文';

-- ----------------------------
-- Indexes structure for table ai_knowledge_chunk
-- ----------------------------
CREATE UNIQUE INDEX "uq_ai_knowledge_chunk_order" ON "public"."ai_knowledge_chunk" USING btree (
  "document_id" "pg_catalog"."uuid_ops" ASC NULLS LAST,
  "ordinal" "pg_catalog"."int4_ops" ASC NULLS LAST
);

-- ----------------------------
-- Primary Key structure for table ai_knowledge_chunk
-- ----------------------------
ALTER TABLE "public"."ai_knowledge_chunk" ADD CONSTRAINT "ai_knowledge_chunk_pkey" PRIMARY KEY ("id");
