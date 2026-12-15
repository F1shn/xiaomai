-- ============================================================
--  校脉 Xiaomai · 校园服务中枢
--  MySQL 8.0 / utf8mb4
--  ------------------------------------------------------------------
--  设计说明：本库为「一网通办 + 智能体」双底座。
--  业务主链路：services(服务目录) -> tickets(工单) -> ticket_events(流转轨迹)
--  智能能力链路：kb_articles / faqs (知识底座) -> agents -> agent_sessions/messages
--  治理链路：users(角色) -> audit_logs(审计) -> announcements(公告)
-- ============================================================

CREATE DATABASE IF NOT EXISTS `xiaomai`
  DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE `xiaomai`;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ---------- 用户 ----------
DROP TABLE IF EXISTS `users`;
CREATE TABLE `users` (
  `id`            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `account`       VARCHAR(40)  NOT NULL COMMENT '学号/工号，登录账号',
  `name`          VARCHAR(40)  NOT NULL,
  `password_hash` VARCHAR(128) NOT NULL,
  `role`          ENUM('student','staff','admin') NOT NULL DEFAULT 'student',
  `college`       VARCHAR(60)  DEFAULT NULL,
  `major`         VARCHAR(60)  DEFAULT NULL,
  `grade`         VARCHAR(12)  DEFAULT NULL,
  `class_name`    VARCHAR(40)  DEFAULT NULL,
  `phone`         VARCHAR(20)  DEFAULT NULL,
  `email`         VARCHAR(80)  DEFAULT NULL,
  `department`    VARCHAR(60)  DEFAULT NULL COMMENT '教职工所属部门',
  `points`        INT          NOT NULL DEFAULT 0 COMMENT '校园积分',
  `status`        TINYINT      NOT NULL DEFAULT 1,
  `created_at`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `last_login_at` DATETIME     DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_users_account` (`account`),
  KEY `idx_users_role` (`role`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户表';

-- ---------- 服务分类 ----------
DROP TABLE IF EXISTS `service_categories`;
CREATE TABLE `service_categories` (
  `id`      INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code`    VARCHAR(32)  NOT NULL,
  `name`    VARCHAR(40)  NOT NULL,
  `icon`    VARCHAR(32)  NOT NULL COMMENT '图标键，前端映射 svg',
  `hue`     VARCHAR(16)  NOT NULL DEFAULT 'clay' COMMENT 'Claude 风格色板键',
  `sort`    INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_cat_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='服务分类';

-- ---------- 服务事项 ----------
DROP TABLE IF EXISTS `services`;
CREATE TABLE `services` (
  `id`           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `category_id`  INT UNSIGNED NOT NULL,
  `code`         VARCHAR(48)  NOT NULL,
  `name`         VARCHAR(80)  NOT NULL,
  `summary`      VARCHAR(200) NOT NULL,
  `description`  TEXT,
  `department`   VARCHAR(60)  NOT NULL COMMENT '承办部门',
  `location`     VARCHAR(80)  DEFAULT NULL,
  `phone`        VARCHAR(40)  DEFAULT NULL,
  `online`       TINYINT      NOT NULL DEFAULT 1 COMMENT '1 可线上办理',
  `duration`     VARCHAR(32)  NOT NULL DEFAULT '1-3 个工作日',
  `fee`          VARCHAR(32)  NOT NULL DEFAULT '免费',
  `audience`     VARCHAR(80)  NOT NULL DEFAULT '全体在校生',
  `materials`    JSON         DEFAULT NULL COMMENT '材料清单 [{name, note, required}]',
  `steps`        JSON         DEFAULT NULL COMMENT '办理流程 [{title, desc}]',
  `form_schema`  JSON         DEFAULT NULL COMMENT '表单字段 [{key,label,type,required,options,placeholder}]',
  `faq`          JSON         DEFAULT NULL,
  `tags`         JSON         DEFAULT NULL,
  `hot`          INT          NOT NULL DEFAULT 0 COMMENT '热度，用于排序',
  `status`       TINYINT      NOT NULL DEFAULT 1,
  `created_at`   DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_services_code` (`code`),
  KEY `idx_services_cat` (`category_id`),
  CONSTRAINT `fk_services_cat` FOREIGN KEY (`category_id`) REFERENCES `service_categories` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='服务事项目录';

-- ---------- 工单 ----------
DROP TABLE IF EXISTS `tickets`;
CREATE TABLE `tickets` (
  `id`            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `ticket_no`     VARCHAR(24)  NOT NULL COMMENT 'XM20261214001',
  `user_id`       INT UNSIGNED NOT NULL,
  `service_id`    INT UNSIGNED DEFAULT NULL,
  `title`         VARCHAR(120) NOT NULL,
  `content`       TEXT         NOT NULL,
  `form_data`     JSON         DEFAULT NULL,
  `attachments`   JSON         DEFAULT NULL,
  `priority`      ENUM('low','normal','high','urgent') NOT NULL DEFAULT 'normal',
  `status`        ENUM('submitted','accepted','processing','need_info','done','closed','canceled')
                  NOT NULL DEFAULT 'submitted',
  `assignee_id`   INT UNSIGNED DEFAULT NULL,
  `contact`       VARCHAR(40)  DEFAULT NULL,
  `expect_at`     DATE         DEFAULT NULL,
  `source`        ENUM('web','agent','phone','counter') NOT NULL DEFAULT 'web',
  `rating`        TINYINT      DEFAULT NULL COMMENT '1-5 星',
  `rating_text`   VARCHAR(300) DEFAULT NULL,
  `created_at`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `finished_at`   DATETIME     DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_tickets_no` (`ticket_no`),
  KEY `idx_tickets_user` (`user_id`),
  KEY `idx_tickets_status` (`status`),
  KEY `idx_tickets_service` (`service_id`),
  KEY `idx_tickets_assignee` (`assignee_id`),
  CONSTRAINT `fk_tickets_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_tickets_service` FOREIGN KEY (`service_id`) REFERENCES `services` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='办事工单';

-- ---------- 工单流转轨迹 ----------
DROP TABLE IF EXISTS `ticket_events`;
CREATE TABLE `ticket_events` (
  `id`          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `ticket_id`   INT UNSIGNED NOT NULL,
  `actor_id`    INT UNSIGNED DEFAULT NULL,
  `actor_name`  VARCHAR(40)  NOT NULL DEFAULT '系统',
  `actor_role`  VARCHAR(16)  NOT NULL DEFAULT 'system',
  `action`      VARCHAR(40)  NOT NULL COMMENT 'create/accept/process/need_info/reply/finish/close/cancel/rate',
  `from_status` VARCHAR(20)  DEFAULT NULL,
  `to_status`   VARCHAR(20)  DEFAULT NULL,
  `note`        TEXT,
  `created_at`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_events_ticket` (`ticket_id`),
  CONSTRAINT `fk_events_ticket` FOREIGN KEY (`ticket_id`) REFERENCES `tickets` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='工单流转轨迹';

-- ---------- 服务分类之外：智能体 ----------
DROP TABLE IF EXISTS `agents`;
CREATE TABLE `agents` (
  `id`            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `code`          VARCHAR(32)  NOT NULL,
  `name`          VARCHAR(40)  NOT NULL,
  `track`         VARCHAR(20)  NOT NULL COMMENT '大赛赛道',
  `track_code`    VARCHAR(24)  NOT NULL,
  `tagline`       VARCHAR(80)  NOT NULL,
  `description`   TEXT,
  `greeting`      TEXT,
  `system_prompt` TEXT         COMMENT '提示词（可展示，体现工程化）',
  `starters`      JSON         DEFAULT NULL COMMENT '开场建议问题',
  `skills`        JSON         DEFAULT NULL COMMENT '能力标签',
  `kb_scope`      JSON         DEFAULT NULL COMMENT '检索范围: 知识库标签/服务 code',
  `hue`           VARCHAR(16)  NOT NULL DEFAULT 'clay',
  `icon`          VARCHAR(24)  NOT NULL DEFAULT 'spark',
  `calls`         INT          NOT NULL DEFAULT 0,
  `sort`          INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_agents_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='智能体定义';

-- ---------- 会话 ----------
DROP TABLE IF EXISTS `agent_sessions`;
CREATE TABLE `agent_sessions` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`    INT UNSIGNED NOT NULL,
  `agent_id`   INT UNSIGNED NOT NULL,
  `title`      VARCHAR(80)  NOT NULL DEFAULT '新的对话',
  `created_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_sess_user` (`user_id`),
  CONSTRAINT `fk_sess_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_sess_agent` FOREIGN KEY (`agent_id`) REFERENCES `agents` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='智能体会话';

-- ---------- 消息 ----------
DROP TABLE IF EXISTS `agent_messages`;
CREATE TABLE `agent_messages` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `session_id` INT UNSIGNED NOT NULL,
  `role`       ENUM('user','assistant') NOT NULL,
  `content`    MEDIUMTEXT   NOT NULL,
  `citations`  JSON         DEFAULT NULL,
  `actions`    JSON         DEFAULT NULL COMMENT '建议动作，如一键建单',
  `latency_ms` INT          DEFAULT NULL,
  `created_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_msg_session` (`session_id`),
  CONSTRAINT `fk_msg_session` FOREIGN KEY (`session_id`) REFERENCES `agent_sessions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='智能体消息';

-- ---------- 知识库 ----------
DROP TABLE IF EXISTS `kb_articles`;
CREATE TABLE `kb_articles` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `title`      VARCHAR(120) NOT NULL,
  `category`   VARCHAR(32)  NOT NULL,
  `summary`    VARCHAR(240) NOT NULL,
  `content`    MEDIUMTEXT   NOT NULL,
  `tags`       JSON         DEFAULT NULL,
  `service_id` INT UNSIGNED DEFAULT NULL,
  `author`     VARCHAR(40)  NOT NULL DEFAULT '校脉编辑部',
  `views`      INT          NOT NULL DEFAULT 0,
  `helpful`    INT          NOT NULL DEFAULT 0,
  `status`     TINYINT      NOT NULL DEFAULT 1,
  `updated_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_kb_cat` (`category`),
  FULLTEXT KEY `ft_kb` (`title`,`summary`,`content`) WITH PARSER ngram
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='知识库';

-- ---------- 常见问题 ----------
DROP TABLE IF EXISTS `faqs`;
CREATE TABLE `faqs` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `question`   VARCHAR(160) NOT NULL,
  `answer`     TEXT         NOT NULL,
  `category`   VARCHAR(32)  NOT NULL,
  `service_id` INT UNSIGNED DEFAULT NULL,
  `hot`        INT          NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_faq_cat` (`category`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='办事常见问题';

-- ---------- 公告 ----------
DROP TABLE IF EXISTS `announcements`;
CREATE TABLE `announcements` (
  `id`           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `title`        VARCHAR(140) NOT NULL,
  `summary`      VARCHAR(240) NOT NULL,
  `content`      MEDIUMTEXT   NOT NULL,
  `category`     VARCHAR(20)  NOT NULL DEFAULT '通知',
  `source`       VARCHAR(60)  NOT NULL DEFAULT '校脉运营组',
  `pinned`       TINYINT      NOT NULL DEFAULT 0,
  `views`        INT          NOT NULL DEFAULT 0,
  `published_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_ann_pub` (`published_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='校园公告';

-- ---------- 大赛队伍 ----------
DROP TABLE IF EXISTS `contest_teams`;
CREATE TABLE `contest_teams` (
  `id`            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `team_no`       VARCHAR(24)  NOT NULL,
  `name`          VARCHAR(60)  NOT NULL,
  `track_code`    VARCHAR(24)  NOT NULL,
  `track`         VARCHAR(20)  NOT NULL,
  `leader`        VARCHAR(40)  NOT NULL,
  `leader_no`     VARCHAR(24)  NOT NULL,
  `members`       JSON         DEFAULT NULL,
  `advisor`       VARCHAR(40)  DEFAULT NULL,
  `college`       VARCHAR(60)  NOT NULL DEFAULT '信息工程学院',
  `project`       VARCHAR(120) NOT NULL,
  `intro`         TEXT,
  `stage`         ENUM('signup','prelim','final','award') NOT NULL DEFAULT 'signup',
  `score_idea`    DECIMAL(5,2) DEFAULT NULL,
  `score_tech`    DECIMAL(5,2) DEFAULT NULL,
  `score_complete` DECIMAL(5,2) DEFAULT NULL,
  `score_speech`  DECIMAL(5,2) DEFAULT NULL,
  `score_safety`  DECIMAL(5,2) DEFAULT NULL,
  `score_total`   DECIMAL(5,2) DEFAULT NULL,
  `rank_no`       INT          DEFAULT NULL,
  `created_at`    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_team_no` (`team_no`),
  KEY `idx_team_track` (`track_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='大赛报名与评分';

-- ---------- 反馈 ----------
DROP TABLE IF EXISTS `feedbacks`;
CREATE TABLE `feedbacks` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`    INT UNSIGNED DEFAULT NULL,
  `type`       ENUM('bug','idea','content','other') NOT NULL DEFAULT 'idea',
  `content`    VARCHAR(600) NOT NULL,
  `contact`    VARCHAR(80)  DEFAULT NULL,
  `handled`    TINYINT      NOT NULL DEFAULT 0,
  `created_at` DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='用户反馈';

-- ---------- 工单号计数器（按日原子自增，避免并发与缓存失效导致的重复） ----------
DROP TABLE IF EXISTS `ticket_seq`;
CREATE TABLE `ticket_seq` (
  `day`  CHAR(8) NOT NULL COMMENT 'YYYYMMDD',
  `n`    INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (`day`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='工单号日计数器';

-- ---------- 审计日志 ----------
DROP TABLE IF EXISTS `audit_logs`;
CREATE TABLE `audit_logs` (
  `id`          BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`     INT UNSIGNED DEFAULT NULL,
  `actor`       VARCHAR(40)  NOT NULL DEFAULT '-',
  `action`      VARCHAR(48)  NOT NULL,
  `target_type` VARCHAR(32)  DEFAULT NULL,
  `target_id`   VARCHAR(32)  DEFAULT NULL,
  `detail`      VARCHAR(400) DEFAULT NULL,
  `created_at`  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_audit_time` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='操作审计';

SET FOREIGN_KEY_CHECKS = 1;
