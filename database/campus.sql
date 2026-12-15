-- ============================================================
--  校脉 Xiaomai · 导航记录表
--  校园节点与道路改为代码内静态数据（database/campus-data.js），
--  此处只保留导航记录，用于热门目的地统计。
-- ============================================================
USE `xiaomai`;
SET NAMES utf8mb4;

DROP TABLE IF EXISTS `campus_routes`;
CREATE TABLE `campus_routes` (
  `id`         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `user_id`    INT UNSIGNED DEFAULT NULL,
  `from_code`  VARCHAR(40) NOT NULL,
  `to_code`    VARCHAR(40) NOT NULL,
  `distance`   INT NOT NULL COMMENT '米',
  `walk_min`   DECIMAL(5,1) NOT NULL,
  `path`       JSON DEFAULT NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_route_time` (`created_at`),
  KEY `idx_route_to` (`to_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='校园导航记录';
