#!/bin/sh
# 仅由 PostgreSQL 官方镜像在全新数据卷运行。应用角色只管理本库，不授予建库或超级用户能力。
set -eu
export QIHE_SERVICE_PASSWORD="$(cat /run/secrets/pg_password)"
psql -X --set=ON_ERROR_STOP=1 --username postgres --dbname "$POSTGRES_DB" <<'SQL'
\getenv secret QIHE_SERVICE_PASSWORD
\getenv db POSTGRES_DB
CREATE ROLE qihe_service LOGIN PASSWORD :'secret';
ALTER DATABASE :"db" OWNER TO qihe_service;
REVOKE CONNECT ON DATABASE :"db" FROM PUBLIC;
SQL
unset QIHE_SERVICE_PASSWORD
