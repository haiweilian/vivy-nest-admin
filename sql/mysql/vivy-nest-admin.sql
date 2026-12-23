/*
 Navicat Premium Data Transfer

 Source Server         : 127.0.0.1
 Source Server Type    : MySQL
 Source Server Version : 80027
 Source Host           : localhost:3306
 Source Schema         : vivy-nest-admin

 Target Server Type    : MySQL
 Target Server Version : 80027
 File Encoding         : 65001

 Date: 08/08/2024 16:07:51
*/

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ----------------------------
-- Table structure for sys_dept
-- ----------------------------
DROP TABLE IF EXISTS `sys_dept`;
CREATE TABLE `sys_dept` (
  `dept_id` bigint NOT NULL AUTO_INCREMENT COMMENT '部门ID',
  `parent_id` bigint NOT NULL DEFAULT '0' COMMENT '父部门ID',
  `ancestors` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '0' COMMENT '祖级列表',
  `dept_name` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '部门名称',
  `dept_sort` int NOT NULL DEFAULT '0' COMMENT '显示顺序',
  `status` char(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '0' COMMENT '部门状态（0正常 1停用）',
  `create_by` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '创建者',
  `create_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '创建时间',
  `update_by` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '更新者',
  `update_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '更新时间',
  PRIMARY KEY (`dept_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='部门表';

-- ----------------------------
-- Records of sys_dept
-- ----------------------------
BEGIN;
INSERT INTO `sys_dept` VALUES (100, 0,   '0',         '总公司',  1, '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dept` VALUES (101, 100, '0,100',     '深圳公司', 1, '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dept` VALUES (102, 100, '0,100',     '长沙公司', 2, '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dept` VALUES (103, 101, '0,100,101', '研发部门', 1, '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dept` VALUES (104, 101, '0,100,101', '市场部门', 2, '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dept` VALUES (105, 101, '0,100,101', '测试部门', 3, '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dept` VALUES (106, 101, '0,100,101', '财务部门', 4, '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dept` VALUES (107, 101, '0,100,101', '运维部门', 5, '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dept` VALUES (108, 102, '0,100,102', '市场部门', 1, '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dept` VALUES (109, 102, '0,100,102', '财务部门', 2, '0', 'admin', sysdate(), 'admin', sysdate());
COMMIT;

-- ----------------------------
-- Table structure for sys_menu
-- ----------------------------
DROP TABLE IF EXISTS `sys_menu`;
CREATE TABLE `sys_menu` (
  `menu_id` bigint NOT NULL AUTO_INCREMENT COMMENT '菜单ID',
  `parent_id` bigint NOT NULL DEFAULT '0' COMMENT '父菜单ID',
  `menu_name` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '菜单名称',
  `menu_type` char(1) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '菜单类型（M目录 C菜单 F按钮）',
  `menu_sort` int NOT NULL DEFAULT '0' COMMENT '显示顺序',
  `status` char(1) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '0' COMMENT '菜单状态（0正常 1停用）',
  `path` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '路由地址',
  `component` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '组件路径',
  `query` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '路由参数',
  `permission` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '权限标识',
  `icon` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '菜单图标',
  `is_visible` char(1) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '1' COMMENT '是否显示（0否 1是）',
  `is_link` char(1) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '0' COMMENT '是否为外链（0否 1是）',
  `is_frame` char(1) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '0' COMMENT '是否为内嵌（0否 1是）',
  `is_cache` char(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '0' COMMENT '是否缓存（0否 1是）',
  `create_by` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '创建者',
  `create_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '创建时间',
  `update_by` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '更新者',
  `update_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '更新时间',
  PRIMARY KEY (`menu_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='菜单权限表';

-- ----------------------------
-- Records of sys_menu
-- ----------------------------
BEGIN;
-- 一级菜单
INSERT INTO `sys_menu` VALUES (1, 0, '系统管理', 'M', 1, '0', 'system',                                        NULL, NULL, NULL, 'ant-design:setting-outlined', '1', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (2, 0, '系统监控', 'M', 2, '0', 'monitor',                                       NULL, NULL, NULL, 'ant-design:fund-outlined',    '1', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (3, 0, '系统工具', 'M', 3, '0', 'tool',                                          NULL, NULL, NULL, 'ant-design:tool-outlined',    '1', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (4, 0, '文档管理', 'M', 4, '0', 'docs',                                          NULL, NULL, NULL, 'ant-design:file-text-outlined', '1', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (5, 0, 'AI大模型', 'M', 5, '0', 'ai',                                           NULL, NULL, NULL, 'ant-design:robot-outlined',   '1', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (9, 0, '项目源码', 'M', 9, '0', 'https://github.com/haiweilian/vivy-nest-admin', NULL, NULL, NULL, 'ant-design:link-outlined',    '1', '1', '0', '0', 'admin', sysdate(), 'admin', sysdate());

-- 二级菜单
INSERT INTO `sys_menu` VALUES (100, 1, '用户管理', 'C', 1, '0', 'user',        'system/user/index',         NULL, 'system:user:list',      NULL, '1', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (101, 1, '角色管理', 'C', 2, '0', 'role',        'system/role/index',         NULL, 'system:role:list',      NULL, '1', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (102, 1, '菜单管理', 'C', 3, '0', 'menu',        'system/menu/index',         NULL, 'system:menu:list',      NULL, '1', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (103, 1, '部门管理', 'C', 4, '0', 'dept',        'system/dept/index',         NULL, 'system:dept:list',      NULL, '1', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (104, 1, '岗位管理', 'C', 5, '0', 'post',        'system/post/index',         NULL, 'system:post:list',      NULL, '1', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (105, 1, '字典管理', 'C', 6, '0', 'dict',        'system/dict/index',         NULL, 'system:dict:list',      NULL, '1', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (106, 1, '字典数据', 'C', 7, '0', 'dict/:type',  'system/dict/$type/index',   NULL, 'system:dict:list',      NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (107, 1, '参数配置', 'C', 8, '0', 'config',      'system/config/index',       NULL, 'system:config:list',    NULL, '1', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (108, 1, '通知公告', 'C', 9, '0', 'notice',      'system/notice/index',       NULL, 'system:notice:list',    NULL, '1', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (109, 2, '操作日志', 'C', 1, '0', 'oper-log',    'monitor/oper-log/index',    NULL, 'monitor:operlog:list',  NULL, '1', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (110, 2, '登录日志', 'C', 2, '0', 'login-log',   'monitor/login-log/index',   NULL, 'monitor:loginlog:list', NULL, '1', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (111, 2, '在线用户', 'C', 3, '0', 'online-user', 'monitor/online-user/index', NULL, 'monitor:online:list',   NULL, '1', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (112, 2, '缓存列表', 'C', 4, '0', 'cache',       'monitor/cache/index',       NULL, 'monitor:cache:list',    NULL, '1', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (113, 2, '任务日志', 'C', 5, '0', 'job/log',     'monitor/job/log/index',     NULL, 'monitor:job:list',      NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (114, 2, '定时任务', 'C', 6, '0', 'job',         'monitor/job/index',         NULL, 'monitor:job:list',      NULL, '1', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (115, 3, '代码生成', 'C', 1, '0', 'gen',         'tool/gen/index',            NULL, 'tool:gen:list',         NULL, '1', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (116, 3, '文件上传', 'C', 2, '0', 'file',        'tool/file/index',           NULL, 'tool:file:list',        NULL, '1', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (117, 3, '系统接口', 'C', 3, '0', 'swagger',     'tool/swagger/index',        NULL, 'tool:swagger:list',     NULL, '1', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (118, 4, '文档空间', 'C', 1, '0', 'space',       'docs/space/index',          NULL, 'doc:space:list',        NULL, '1', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (119, 5, '智能体模型', 'C', 1, '0', 'chat-model', 'ai/chat-model/index',           NULL, 'ai:chat-model:list',      NULL, '1', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (120, 5, '智能体统计', 'C', 2, '0', 'chat-statistics', 'ai/chat-statistics/index', NULL, 'ai:chat-statistics:list', NULL, '1', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (121, 5, '知识库管理', 'C', 3, '0', 'knowledge',  'ai/knowledge/index',            NULL, 'ai:knowledge:list',       NULL, '1', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());

-- 用户管理按钮
INSERT INTO `sys_menu` VALUES (1000, 100, '用户查询', 'F', 1, '0', NULL, NULL, NULL, 'system:user:query',  NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1001, 100, '用户新增', 'F', 2, '0', NULL, NULL, NULL, 'system:user:add',    NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1002, 100, '用户修改', 'F', 3, '0', NULL, NULL, NULL, 'system:user:update', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1003, 100, '用户删除', 'F', 4, '0', NULL, NULL, NULL, 'system:user:delete', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1004, 100, '用户导出', 'F', 5, '0', NULL, NULL, NULL, 'system:user:export', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1005, 100, '用户导入', 'F', 6, '0', NULL, NULL, NULL, 'system:user:import', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());

-- 角色管理按钮
INSERT INTO `sys_menu` VALUES (1006, 101, '角色查询', 'F', 1, '0', NULL, NULL, NULL, 'system:role:query',  NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1007, 101, '角色新增', 'F', 2, '0', NULL, NULL, NULL, 'system:role:add',    NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1008, 101, '角色修改', 'F', 3, '0', NULL, NULL, NULL, 'system:role:update', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1009, 101, '角色删除', 'F', 4, '0', NULL, NULL, NULL, 'system:role:delete', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());

-- 菜单管理按钮
INSERT INTO `sys_menu` VALUES (1010, 102, '菜单查询', 'F', 1, '0', NULL, NULL, NULL, 'system:menu:query',  NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1011, 102, '菜单新增', 'F', 2, '0', NULL, NULL, NULL, 'system:menu:add',    NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1012, 102, '菜单修改', 'F', 3, '0', NULL, NULL, NULL, 'system:menu:update', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1013, 102, '菜单删除', 'F', 4, '0', NULL, NULL, NULL, 'system:menu:delete', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());

-- 部门管理按钮
INSERT INTO `sys_menu` VALUES (1014, 103, '部门查询', 'F', 1, '0', NULL, NULL, NULL, 'system:dept:query',  NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1015, 103, '部门新增', 'F', 2, '0', NULL, NULL, NULL, 'system:dept:add',    NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1016, 103, '部门修改', 'F', 3, '0', NULL, NULL, NULL, 'system:dept:update', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1017, 103, '部门删除', 'F', 4, '0', NULL, NULL, NULL, 'system:dept:delete', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());

-- 岗位管理按钮
INSERT INTO `sys_menu` VALUES (1018, 104, '岗位查询', 'F', 1, '0', NULL, NULL, NULL, 'system:post:query',  NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1019, 104, '岗位新增', 'F', 2, '0', NULL, NULL, NULL, 'system:post:add',    NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1020, 104, '岗位修改', 'F', 3, '0', NULL, NULL, NULL, 'system:post:update', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1021, 104, '岗位删除', 'F', 4, '0', NULL, NULL, NULL, 'system:post:delete', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());

-- 字典管理按钮
INSERT INTO `sys_menu` VALUES (1022, 105, '字典查询', 'F', 1, '0', NULL, NULL, NULL, 'system:dict:query',  NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1023, 105, '字典新增', 'F', 2, '0', NULL, NULL, NULL, 'system:dict:add',    NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1024, 105, '字典修改', 'F', 3, '0', NULL, NULL, NULL, 'system:dict:update', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1025, 105, '字典删除', 'F', 4, '0', NULL, NULL, NULL, 'system:dict:delete', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());

-- 参数配置按钮
INSERT INTO `sys_menu` VALUES (1026, 107, '参数查询', 'F', 1, '0', NULL, NULL, NULL, 'system:config:query',  NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1027, 107, '参数新增', 'F', 2, '0', NULL, NULL, NULL, 'system:config:add',    NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1028, 107, '参数修改', 'F', 3, '0', NULL, NULL, NULL, 'system:config:update', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1029, 107, '参数删除', 'F', 4, '0', NULL, NULL, NULL, 'system:config:delete', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());

-- 通知公告按钮
INSERT INTO `sys_menu` VALUES (1030, 108, '公告查询', 'F', 1, '0', NULL, NULL, NULL, 'system:notice:query',  NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1031, 108, '公告新增', 'F', 2, '0', NULL, NULL, NULL, 'system:notice:add',    NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1032, 108, '公告修改', 'F', 3, '0', NULL, NULL, NULL, 'system:notice:update', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1033, 108, '公告删除', 'F', 4, '0', NULL, NULL, NULL, 'system:notice:delete', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());

-- 操作日志按钮
INSERT INTO `sys_menu` VALUES (1034, 109, '操作日志查询', 'F', 1, '0', NULL, NULL, NULL, 'system:operLog:query',  NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1035, 109, '操作日志删除', 'F', 2, '0', NULL, NULL, NULL, 'system:operLog:delete', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());

-- 登录日志按钮
INSERT INTO `sys_menu` VALUES (1036, 110, '登录日志查询', 'F', 1, '0', NULL, NULL, NULL, 'system:loginLog:query',  NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1037, 110, '登录日志删除', 'F', 2, '0', NULL, NULL, NULL, 'system:loginLog:delete', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());

-- 在线用户按钮
INSERT INTO `sys_menu` VALUES (1038, 111, '在线查询', 'F', 1, '0', NULL, NULL, NULL, 'monitor:onlineUser:query',  NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1039, 111, '在线强退', 'F', 2, '0', NULL, NULL, NULL, 'monitor:onlineUser:logout', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());

-- 缓存列表按钮
INSERT INTO `sys_menu` VALUES (1040, 112, '缓存查询', 'F', 1, '0', NULL, NULL, NULL, 'monitor:cache:query',  NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1041, 112, '缓存删除', 'F', 2, '0', NULL, NULL, NULL, 'monitor:cache:delete', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());

-- 定时任务按钮
INSERT INTO `sys_menu` VALUES (1042, 114, '任务查询', 'F', 1, '0', NULL, NULL, NULL, 'monitor:job:query',  NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1043, 114, '任务新增', 'F', 2, '0', NULL, NULL, NULL, 'monitor:job:add',    NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1044, 114, '任务修改', 'F', 3, '0', NULL, NULL, NULL, 'monitor:job:update', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1045, 114, '任务删除', 'F', 4, '0', NULL, NULL, NULL, 'monitor:job:delete', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());

-- 文档空间按钮
INSERT INTO `sys_menu` VALUES (1046, 118, '文档新增', 'F', 1, '0', NULL, NULL, NULL, 'doc:space:add',        NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1047, 118, '文档修改', 'F', 2, '0', NULL, NULL, NULL, 'doc:space:update',     NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1048, 118, '文档删除', 'F', 3, '0', NULL, NULL, NULL, 'doc:space:delete',     NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1049, 118, '文档分享', 'F', 4, '0', NULL, NULL, NULL, 'doc:space:share',      NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());

-- 智能体模型按钮
INSERT INTO `sys_menu` VALUES (1050, 119,  '智能体',  'F', 1, '0', NULL, NULL, NULL, 'ai:chat:use',          NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1051, 119,  '模型查询', 'F', 2, '0', NULL, NULL, NULL, 'ai:chat-model:query',  NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1052, 119,  '模型新增', 'F', 3, '0', NULL, NULL, NULL, 'ai:chat-model:add',    NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1053, 119,  '模型修改', 'F', 4, '0', NULL, NULL, NULL, 'ai:chat-model:update', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1054, 119,  '模型删除', 'F', 5, '0', NULL, NULL, NULL, 'ai:chat-model:delete', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1055, 119,  '模型测试', 'F', 6, '0', NULL, NULL, NULL, 'ai:chat-model:test',   NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());

-- 知识库管理按钮
INSERT INTO `sys_menu` VALUES (1056, 121, '文档检索', 'F', 1, '0', NULL, NULL, NULL, 'ai:knowledge:use',    NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1057, 121, '文档查询', 'F', 2, '0', NULL, NULL, NULL, 'ai:knowledge:query',  NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1058, 121, '文档上传', 'F', 3, '0', NULL, NULL, NULL, 'ai:knowledge:add',    NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1059, 121, '重建索引', 'F', 4, '0', NULL, NULL, NULL, 'ai:knowledge:update', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_menu` VALUES (1060, 121, '文档删除', 'F', 5, '0', NULL, NULL, NULL, 'ai:knowledge:delete', NULL, '0', '0', '0', '0', 'admin', sysdate(), 'admin', sysdate());
COMMIT;

-- ----------------------------
-- Table structure for sys_post
-- ----------------------------
DROP TABLE IF EXISTS `sys_post`;
CREATE TABLE `sys_post` (
  `post_id` bigint NOT NULL AUTO_INCREMENT COMMENT '岗位ID',
  `post_name` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '岗位名称',
  `post_code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '岗位编码',
  `post_sort` int NOT NULL DEFAULT '0' COMMENT '显示顺序',
  `status` char(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '0' COMMENT '岗位状态（0正常 1停用）',
  `create_by` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '创建者',
  `create_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '创建时间',
  `update_by` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '更新者',
  `update_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '更新时间',
  PRIMARY KEY (`post_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='岗位信息表';

-- ----------------------------
-- Records of sys_post
-- ----------------------------
BEGIN;
INSERT INTO `sys_post` VALUES (1, '董事长', 'CEO', 1, '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_post` VALUES (2, '项目经理', 'SE', 2, '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_post` VALUES (3, '人力资源', 'HR', 3, '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_post` VALUES (4, '普通员工', 'USER', 4, '0', 'admin', sysdate(), 'admin', sysdate());
COMMIT;

-- ----------------------------
-- Table structure for sys_role
-- ----------------------------
DROP TABLE IF EXISTS `sys_role`;
CREATE TABLE `sys_role` (
  `role_id` bigint NOT NULL AUTO_INCREMENT COMMENT '角色ID',
  `role_name` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '角色名称',
  `role_code` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '角色编码',
  `role_sort` int NOT NULL DEFAULT '0' COMMENT '显示顺序',
  `data_scope` char(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '1' COMMENT '数据范围（1全部数据权限 2自定数据权限 3本部门数据权限 4本部门及以下数据权限 5仅本人数据权限）',
  `status` char(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '0' COMMENT '角色状态（0正常 1停用）',
  `create_by` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '创建者',
  `create_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '创建时间',
  `update_by` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '更新者',
  `update_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '更新时间',
  PRIMARY KEY (`role_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='角色信息表';

-- ----------------------------
-- Records of sys_role
-- ----------------------------
BEGIN;
INSERT INTO `sys_role` VALUES (1, '超级管理员', 'admin', 1, '1', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_role` VALUES (2, '普通角色', 'common', 2, '2', '0', 'admin', sysdate(), 'admin', sysdate());
COMMIT;

-- ----------------------------
-- Table structure for sys_role_dept
-- ----------------------------
DROP TABLE IF EXISTS `sys_role_dept`;
CREATE TABLE `sys_role_dept` (
  `role_id` bigint NOT NULL COMMENT '用户ID',
  `dept_id` bigint NOT NULL COMMENT '部门ID',
  `create_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '创建时间',
  `update_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '更新时间',
  PRIMARY KEY (`role_id`,`dept_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='角色和部门关联表 角色1-N部门';

-- ----------------------------
-- Records of sys_role_dept
-- ----------------------------
BEGIN;
INSERT INTO `sys_role_dept` VALUES (2, 105, sysdate(), sysdate());
COMMIT;

-- ----------------------------
-- Table structure for sys_role_menu
-- ----------------------------
DROP TABLE IF EXISTS `sys_role_menu`;
CREATE TABLE `sys_role_menu` (
  `role_id` bigint NOT NULL COMMENT '角色ID',
  `menu_id` bigint NOT NULL COMMENT '菜单ID',
  `create_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '创建时间',
  `update_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '更新时间',
  PRIMARY KEY (`role_id`,`menu_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='角色和菜单关联表 角色1-N菜单';

-- ----------------------------
-- Records of sys_role_menu
-- ----------------------------
BEGIN;
INSERT INTO `sys_role_menu` VALUES (2, 1, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 4, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 100, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 101, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 102, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 103, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 104, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 105, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 106, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 107, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 108, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1000, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1001, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1002, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1003, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1004, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1005, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1006, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1007, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1008, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1009, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1010, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1011, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1012, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1013, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1014, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1015, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1016, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1017, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1018, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1019, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1020, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1021, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1022, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1023, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1024, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1025, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1026, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1027, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1028, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1029, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1030, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1031, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1032, sysdate(), sysdate());
INSERT INTO `sys_role_menu` VALUES (2, 1033, sysdate(), sysdate());
COMMIT;

-- ----------------------------
-- Table structure for sys_user
-- ----------------------------
DROP TABLE IF EXISTS `sys_user`;
CREATE TABLE `sys_user` (
  `user_id` bigint NOT NULL AUTO_INCREMENT COMMENT '用户ID',
  `dept_id` bigint DEFAULT NULL COMMENT '部门ID',
  `user_name` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '用户账号',
  `nick_name` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '用户昵称',
  `user_type` char(2) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '00' COMMENT '用户类型（00系统用户）',
  `email` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '用户邮箱',
  `phonenumber` varchar(11) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '手机号码',
  `sex` char(1) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '3' COMMENT '用户性别（1男 2女 3保密）',
  `avatar` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '头像地址',
  `password` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '密码',
  `status` char(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '0' COMMENT '用户状态（0正常 1停用 2删除）',
  `create_by` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '创建者',
  `create_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '创建时间',
  `update_by` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '更新者',
  `update_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '更新时间',
  PRIMARY KEY (`user_id`),
  UNIQUE KEY `IDX_9d0ba62d30b6362c5651c6c261` (`user_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户信息表';

-- ----------------------------
-- Records of sys_user
-- ----------------------------
BEGIN;
INSERT INTO `sys_user` VALUES (1, 100, 'admin', '管理员', '00', 'admin@vivy.com', '18688888888', '1', '/static/avatar/admin.png', '$2b$10$r1Eul7Lc388k9rphYYt9uO0k1LWw.3ArgbX0VrhjjG1h4lDjBq9tq', '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_user` VALUES (2, 105, 'test', '测试员', '00', 'test@vivy.com', '18666666666', '1', '/static/avatar/test.png', '$2b$10$r1Eul7Lc388k9rphYYt9uO0k1LWw.3ArgbX0VrhjjG1h4lDjBq9tq', '0', 'admin', sysdate(), 'admin', sysdate());
COMMIT;

-- ----------------------------
-- Table structure for sys_user_post
-- ----------------------------
DROP TABLE IF EXISTS `sys_user_post`;
CREATE TABLE `sys_user_post` (
  `user_id` bigint NOT NULL COMMENT '用户ID',
  `post_id` bigint NOT NULL COMMENT '岗位ID',
  `create_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '创建时间',
  `update_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '更新时间',
  PRIMARY KEY (`user_id`,`post_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户与岗位关联表 用户1-N岗位';

-- ----------------------------
-- Records of sys_user_post
-- ----------------------------
BEGIN;
INSERT INTO `sys_user_post` VALUES (1, 1, sysdate(), sysdate());
INSERT INTO `sys_user_post` VALUES (2, 2, sysdate(), sysdate());
COMMIT;

-- ----------------------------
-- Table structure for sys_user_role
-- ----------------------------
DROP TABLE IF EXISTS `sys_user_role`;
CREATE TABLE `sys_user_role` (
  `user_id` bigint NOT NULL COMMENT '用户ID',
  `role_id` bigint NOT NULL COMMENT '角色ID',
  `create_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '创建时间',
  `update_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '更新时间',
  PRIMARY KEY (`user_id`,`role_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='用户和角色关联表 用户1-N角色';

-- ----------------------------
-- Records of sys_user_role
-- ----------------------------
BEGIN;
INSERT INTO `sys_user_role` VALUES (1, 1, sysdate(), sysdate());
INSERT INTO `sys_user_role` VALUES (2, 2, sysdate(), sysdate());
COMMIT;

-- ----------------------------
-- Table structure for sys_dict_type
-- ----------------------------
DROP TABLE IF EXISTS `sys_dict_type`;
CREATE TABLE `sys_dict_type` (
  `dict_id` bigint NOT NULL AUTO_INCREMENT COMMENT '字典ID',
  `dict_name` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字典名称',
  `dict_type` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字典类型',
  `dict_sort` int NOT NULL DEFAULT '0' COMMENT '显示顺序',
  `status` char(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '0' COMMENT '字典状态（0正常 1停用）',
  `create_by` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '创建者',
  `create_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '创建时间',
  `update_by` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '更新者',
  `update_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '更新时间',
  PRIMARY KEY (`dict_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='字典类型表';

-- ----------------------------
-- Records of sys_dict_type
-- ----------------------------
BEGIN;
INSERT INTO `sys_dict_type` VALUES (1, '用户性别', 'sys_user_sex', 1, '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_type` VALUES (2, '系统是否', 'sys_yes_no', 2, '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_type` VALUES (3, '系统开关', 'sys_normal_disable', 3, '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_type` VALUES (4, '系统成败', 'sys_success_failure', 4, '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_type` VALUES (5, '操作类型', 'sys_oper_type', 5, '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_type` VALUES (6, '任务分组', 'sys_job_group', 6, '0', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_type` VALUES (7, '公告类型', 'sys_notice_type', 7, '0', 'admin', sysdate(), 'admin', sysdate());
COMMIT;

-- ----------------------------
-- Table structure for sys_dict_data
-- ----------------------------
DROP TABLE IF EXISTS `sys_dict_data`;
CREATE TABLE `sys_dict_data` (
  `dict_id` bigint NOT NULL AUTO_INCREMENT COMMENT '字典ID',
  `dict_type` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字典类型',
  `dict_label` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字典标签',
  `dict_value` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '字典键值',
  `dict_sort` int NOT NULL DEFAULT '0' COMMENT '显示顺序',
  `status` char(1) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '0' COMMENT '字典状态（0正常 1停用）',
  `css_class` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '样式属性（其他样式扩展）',
  `list_class` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '表格回显样式',
  `create_by` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '创建者',
  `create_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '创建时间',
  `update_by` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '更新者',
  `update_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '更新时间',
  PRIMARY KEY (`dict_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='字典数据表';

-- ----------------------------
-- Records of sys_dict_data
-- ----------------------------
BEGIN;
INSERT INTO `sys_dict_data` VALUES (1, 'sys_user_sex', '男', '1', 1, '0', NULL, NULL, 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_data` VALUES (2, 'sys_user_sex', '女', '2', 2, '0', NULL, NULL, 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_data` VALUES (3, 'sys_user_sex', '保密', '3', 3, '0', NULL, NULL, 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_data` VALUES (4, 'sys_yes_no', '是', '1', 1, '0', NULL, NULL, 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_data` VALUES (5, 'sys_yes_no', '否', '0', 2, '0', NULL, NULL, 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_data` VALUES (6, 'sys_normal_disable', '正常', '0', 1, '0', NULL, 'success', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_data` VALUES (7, 'sys_normal_disable', '停用', '1', 2, '0', NULL, 'danger', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_data` VALUES (8, 'sys_success_failure', '成功', '0', 1, '0', NULL, 'success', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_data` VALUES (9, 'sys_success_failure', '失败', '1', 2, '0', NULL, 'danger', 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_data` VALUES (10, 'sys_oper_type', '其它', '0', 99, '0', NULL, NULL, 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_data` VALUES (11, 'sys_oper_type', '查询', '1', 1, '0', NULL, NULL, 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_data` VALUES (12, 'sys_oper_type', '新增', '2', 2, '0', NULL, NULL, 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_data` VALUES (13, 'sys_oper_type', '修改', '3', 3, '0', NULL, NULL, 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_data` VALUES (14, 'sys_oper_type', '删除', '4', 4, '0', NULL, NULL, 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_data` VALUES (15, 'sys_oper_type', '授权', '5', 5, '0', NULL, NULL, 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_data` VALUES (16, 'sys_oper_type', '导出', '6', 6, '0', NULL, NULL, 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_data` VALUES (17, 'sys_oper_type', '导入', '7', 7, '0', NULL, NULL, 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_data` VALUES (18, 'sys_oper_type', '强退', '8', 8, '0', NULL, NULL, 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_data` VALUES (19, 'sys_oper_type', '生成代码', '9', 9, '0', NULL, NULL, 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_data` VALUES (20, 'sys_oper_type', '清空数据', '10', 10, '0', NULL, NULL, 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_data` VALUES (21, 'sys_job_group', '默认', '0', 1, '0', NULL, NULL, 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_data` VALUES (22, 'sys_job_group', '系统', '1', 2, '0', NULL, NULL, 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_data` VALUES (23, 'sys_notice_type', '通知', '1', 1, '0', NULL, NULL, 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_dict_data` VALUES (24, 'sys_notice_type', '公告', '2', 2, '0', NULL, NULL, 'admin', sysdate(), 'admin', sysdate());
COMMIT;

-- ----------------------------
-- Table structure for sys_config
-- ----------------------------
DROP TABLE IF EXISTS `sys_config`;
CREATE TABLE `sys_config` (
  `config_id` bigint NOT NULL AUTO_INCREMENT COMMENT '参数ID',
  `config_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '参数名称',
  `config_key` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '参数键名',
  `config_value` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '参数键值',
  `status` char(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '0' COMMENT '状态（0正常 1停用）',
  `create_by` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '创建者',
  `create_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '创建时间',
  `update_by` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '更新者',
  `update_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '更新时间',
  `remark` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  PRIMARY KEY (`config_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='参数配置表';

-- ----------------------------
-- Records of sys_config
-- ----------------------------
BEGIN;
INSERT INTO `sys_config` VALUES (1, '用户管理-账号初始密码', 'sys.user.initPassword', 'Aa@123456', '0', 'admin', sysdate(), 'admin', sysdate(), '初始化密码（Aa@123456）');
INSERT INTO `sys_config` VALUES (2, '账号管理-验证码开关', 'sys.account.enableCaptcha', 'true', '0', 'admin', sysdate(), 'admin', sysdate(), '是否开启验证码功能（true开启，false关闭）');
COMMIT;

-- ----------------------------
-- Table structure for sys_notice
-- ----------------------------
DROP TABLE IF EXISTS `sys_notice`;
CREATE TABLE `sys_notice` (
  `notice_id` bigint NOT NULL AUTO_INCREMENT COMMENT '公告ID',
  `notice_title` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '公告标题',
  `notice_type` char(2) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '公告类型（1通知 2公告）',
  `notice_content` longblob NOT NULL COMMENT '公告内容',
  `status` char(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '公告状态（0正常 1关闭）',
  `create_by` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '创建者',
  `create_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '创建时间',
  `update_by` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '更新者',
  `update_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '更新时间',
  PRIMARY KEY (`notice_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='通知公告表';

-- ----------------------------
-- Records of sys_notice
-- ----------------------------
BEGIN;
COMMIT;

-- ----------------------------
-- Table structure for sys_login_log
-- ----------------------------
DROP TABLE IF EXISTS `sys_login_log`;
CREATE TABLE `sys_login_log` (
  `login_id` bigint NOT NULL AUTO_INCREMENT COMMENT '登录ID',
  `login_name` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '用户账号',
  `login_type` char(1) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '登录类型',
  `login_status` char(1) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '登录状态',
  `login_ip` varchar(128) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '主机地址',
  `login_location` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '登录地点',
  `login_message` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '登录信息',
  `user_agent` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '用户代理',
  `create_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '创建时间',
  `update_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '更新时间',
  PRIMARY KEY (`login_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='登录日志表';

-- ----------------------------
-- Records of sys_login_log
-- ----------------------------
BEGIN;
COMMIT;

-- ----------------------------
-- Table structure for sys_oper_log
-- ----------------------------
DROP TABLE IF EXISTS `sys_oper_log`;
CREATE TABLE `sys_oper_log` (
  `oper_id` bigint NOT NULL AUTO_INCREMENT COMMENT '操作ID',
  `title` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '模块标题',
  `oper_type` char(2) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '操作类型',
  `oper_name` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '操作人员',
  `oper_method` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '方法名称',
  `oper_ip` varchar(128) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '主机地址',
  `oper_location` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '操作地点',
  `oper_status` char(1) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '操作状态',
  `request_url` varchar(1000) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '请求URL',
  `request_method` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '请求方式',
  `request_param` varchar(2000) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '请求参数',
  `request_result` varchar(2000) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '请求返回结果',
  `request_errmsg` varchar(2000) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '请求错误消息',
  `create_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '创建时间',
  `update_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '更新时间',
  PRIMARY KEY (`oper_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='操作日志表';

-- ----------------------------
-- Records of sys_oper_log
-- ----------------------------
BEGIN;
COMMIT;

-- ----------------------------
-- Table structure for sys_job
-- ----------------------------
DROP TABLE IF EXISTS `sys_job`;
CREATE TABLE `sys_job` (
  `job_id` bigint NOT NULL AUTO_INCREMENT COMMENT '任务ID',
  `job_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '任务名称',
  `job_group` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '任务组名',
  `invoke_target` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '调用目标',
  `invoke_params` varchar(500) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '调用参数',
  `cron_expression` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'Cron表达式',
  `status` char(1) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '0' COMMENT '状态（0正常 1停用）',
  `create_by` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '创建者',
  `create_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '创建时间',
  `update_by` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '更新者',
  `update_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '更新时间',
  `remark` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '备注',
  PRIMARY KEY (`job_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='定时任务表';

-- ----------------------------
-- Records of sys_job
-- ----------------------------
BEGIN;
INSERT INTO `sys_job` VALUES (1, '无参数', '0', 'CallTask.noParams', NULL, '0 0 * * * *', '0', 'admin', sysdate(), 'admin', sysdate(), NULL);
INSERT INTO `sys_job` VALUES (2, '数字参数', '0', 'CallTask.numberParams', '1', '0 0 * * * *', '1', 'admin', sysdate(), 'admin', sysdate(), NULL);
INSERT INTO `sys_job` VALUES (3, '字符串参数', '0', 'CallTask.stringParams', '\'1\'', '0 0 * * * *', '1', 'admin', sysdate(), 'admin', sysdate(), NULL);
INSERT INTO `sys_job` VALUES (4, '布尔参数', '0', 'CallTask.booleanParams', 'true', '0 0 * * * *', '1', 'admin', sysdate(), 'admin', sysdate(), NULL);
INSERT INTO `sys_job` VALUES (5, '对象参数', '0', 'CallTask.objectParams', '{\"a\":1,\"b\":2}', '0 0 * * * *', '1', 'admin', sysdate(), 'admin', sysdate(), NULL);
INSERT INTO `sys_job` VALUES (6, '测试错误', '0', 'CallTask.errorParams', NULL, '0 0 * * * *', '1', 'admin', sysdate(), 'admin', sysdate(), NULL);
COMMIT;

-- ----------------------------
-- Table structure for sys_job_log
-- ----------------------------
DROP TABLE IF EXISTS `sys_job_log`;
CREATE TABLE `sys_job_log` (
  `job_log_id` bigint NOT NULL AUTO_INCREMENT COMMENT '任务日志ID',
  `job_id` bigint NOT NULL COMMENT '任务ID',
  `job_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '任务名称',
  `job_group` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '任务组名',
  `invoke_target` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '调用目标',
  `invoke_params` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '调用参数',
  `invoke_message` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '调用信息',
  `exception_message` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '异常信息',
  `status` char(1) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '0' COMMENT '状态（0成功 1失败）',
  `create_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '创建时间',
  `update_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '更新时间',
  PRIMARY KEY (`job_log_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='定时任务日志表';

-- ----------------------------
-- Records of job_log
-- ----------------------------
BEGIN;
COMMIT;

-- ----------------------------
-- Table structure for sys_file
-- ----------------------------
DROP TABLE IF EXISTS `sys_file`;
CREATE TABLE `sys_file` (
  `file_id` bigint NOT NULL AUTO_INCREMENT COMMENT '文件ID',
  `file_use` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '文件用途',
  `file_url` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '文件路径',
  `file_name` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '文件名称',
  `file_size` bigint NOT NULL COMMENT '文件大小',
  `file_type` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '文件类型',
  `file_width` int DEFAULT NULL COMMENT '媒体宽度（像素）',
  `file_height` int DEFAULT NULL COMMENT '媒体高度（像素）',
  `create_by` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '创建者',
  `create_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '创建时间',
  `update_by` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '更新者',
  `update_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '更新时间',
  PRIMARY KEY (`file_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='文件表';

-- ----------------------------
-- Records of sys_file
-- ----------------------------
BEGIN;
INSERT INTO `sys_file` VALUES (1, '系统', '/uploads/avatar/admin.png', 'admin.png', 30379, 'image/png', 280, 280, 'admin', sysdate(), 'admin', sysdate());
INSERT INTO `sys_file` VALUES (2, '系统', '/uploads/avatar/test.png',  'admin.png', 30379, 'image/png', 280, 280, 'admin', sysdate(), 'admin', sysdate());
COMMIT;

-- ----------------------------
-- Table structure for gen_table
-- ----------------------------
DROP TABLE IF EXISTS `gen_table`;
CREATE TABLE `gen_table` (
  `table_id` int NOT NULL AUTO_INCREMENT COMMENT '编号',
  `table_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '表名称',
  `table_comment` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '表描述',
  `sub_table_name` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '关联子表的表名',
  `sub_table_fk_name` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '子表关联的外键名',
  `class_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '实体类名称',
  `template_category` varchar(2) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '1' COMMENT '生成模板分类',
  `module_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '生成模块名',
  `business_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '生成业务名',
  `function_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '生成功能名',
  `function_author` varchar(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '生成功能作者',
  `create_by` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '创建者',
  `create_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '创建时间',
  `update_by` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '更新者',
  `update_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '更新时间',
  PRIMARY KEY (`table_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='代码生成业务表';

-- ----------------------------
-- Records of gen_table
-- ----------------------------
BEGIN;
COMMIT;

-- ----------------------------
-- Table structure for gen_table_column
-- ----------------------------
DROP TABLE IF EXISTS `gen_table_column`;
CREATE TABLE `gen_table_column` (
  `column_id` int NOT NULL AUTO_INCREMENT COMMENT '编号',
  `table_id` int NOT NULL COMMENT '归属表编号',
  `column_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '列名称',
  `column_type` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '列类型',
  `column_sort` int NOT NULL DEFAULT '0' COMMENT '列顺序',
  `column_comment` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '列描述',
  `is_pk` char(1) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '是否主键（0否 1是）',
  `is_increment` char(1) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '是否自增（0否 1是）',
  `is_required` char(1) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '是否必填（0否 1是）',
  `is_insert` char(1) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '是否为插入字段（0否 1是）',
  `is_edit` char(1) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '是否编辑字段（0否 1是）',
  `is_list` char(1) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '是否列表字段（0否 1是）',
  `is_query` char(1) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '是否查询字段（0否 1是）',
  `field_name` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '属性名称',
  `tslang_type` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'TS类型',
  `javalang_type` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'JAVA类型',
  `query_type` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '查询方式',
  `html_type` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '显示类型',
  `dict_type` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '字典类型',
  `create_by` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '创建者',
  `create_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '创建时间',
  `update_by` varchar(50) CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '更新者',
  `update_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '更新时间',
  PRIMARY KEY (`column_id`),
  KEY `table_fk` (`table_id`),
  CONSTRAINT `table_fk` FOREIGN KEY (`table_id`) REFERENCES `gen_table` (`table_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='代码生成业务表字段';

-- ----------------------------
-- Records of gen_table
-- ----------------------------
BEGIN;
COMMIT;

-- ----------------------------
-- Table structure for doc_space
-- ----------------------------
DROP TABLE IF EXISTS `doc_space`;
CREATE TABLE `doc_space` (
  `space_id` varchar(21) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '空间ID',
  `space_title` varchar(100) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '空间标题',
  `space_desc` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '空间简介',
  `status` char(1) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '0' COMMENT '空间状态（0正常 1关闭）',
  `create_by` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '创建者',
  `create_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '创建时间',
  `update_by` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '更新者',
  `update_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '更新时间',
  PRIMARY KEY (`space_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='文档空间表';

-- ----------------------------
-- Records of doc_space
-- ----------------------------
BEGIN;
COMMIT;

-- ----------------------------
-- Table structure for doc_space_page
-- ----------------------------
DROP TABLE IF EXISTS `doc_space_page`;
CREATE TABLE `doc_space_page` (
  `page_id` varchar(21) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '页面ID',
  `space_id` varchar(21) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '所属空间ID',
  `parent_id` varchar(21) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '0' COMMENT '父页面ID（0为空间第一层）',
  `page_sort` int NOT NULL DEFAULT '0' COMMENT '同级排序',
  `page_title` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '页面标题',
  `content` longtext COLLATE utf8mb4_unicode_ci COMMENT 'Markdown正文',
  `create_by` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '创建者',
  `create_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '创建时间',
  `update_by` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '更新者',
  `update_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '更新时间',
  PRIMARY KEY (`page_id`),
  KEY `idx_doc_space_page_tree` (`space_id`,`parent_id`,`page_sort`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='文档空间页面表';

-- ----------------------------
-- Records of doc_space_page
-- ----------------------------
BEGIN;
COMMIT;

-- ----------------------------
-- Table structure for doc_space_share
-- ----------------------------
DROP TABLE IF EXISTS `doc_space_share`;
CREATE TABLE `doc_space_share` (
  `share_id` varchar(21) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '分享ID',
  `space_id` varchar(21) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '所属空间ID',
  `page_id` varchar(21) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '分享页面ID（空为整个空间）',
  `share_token` varchar(32) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '分享标识',
  `access_type` varchar(10) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT '访问方式（public公开 login登录）',
  `status` char(1) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT '0' COMMENT '分享状态（0正常 1关闭）',
  `create_by` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '创建者',
  `create_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) COMMENT '创建时间',
  `update_by` varchar(50) COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT '更新者',
  `update_time` datetime(6) NOT NULL DEFAULT CURRENT_TIMESTAMP(6) ON UPDATE CURRENT_TIMESTAMP(6) COMMENT '更新时间',
  PRIMARY KEY (`share_id`),
  UNIQUE KEY `uk_doc_space_share_token` (`share_token`),
  KEY `idx_doc_space_share_space` (`space_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='文档空间分享表';

-- ----------------------------
-- Records of doc_space_share
-- ----------------------------
BEGIN;
COMMIT;

SET FOREIGN_KEY_CHECKS = 1;
