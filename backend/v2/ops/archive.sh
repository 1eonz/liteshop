#!/bin/sh
# 单次、定时和恢复共用归档格式。名称含 UTC 时间和随机标识，每次排他创建，不覆盖既有文件。
set -eu
umask 077

# 只从指定 Compose 服务导出当前应用库。校验结束才生成完成标记，半成品保留供人工排查。
save_snapshot() {
  name="$(date -u +%Y%m%dT%H%M%SZ)-$(cat /proc/sys/kernel/random/uuid)"
  mkdir "/archives/$name"
  (
    cd "/archives/$name"
    export PGPASSWORD="$(cat /run/secrets/pg_password)"
    pg_dump -h postgres -U qihe_service -d "$POSTGRES_DB" -Fc --no-owner --no-acl -f data.dump
    pg_restore --list data.dump >/dev/null
    sha256sum data.dump > checksum
    printf '%s\n' "$name"
  )
}

case "$1" in
  once) save_snapshot ;;
  schedule)
    # 首份在启动时生成；失败退出后由 Compose 重启重试，监控不能把缺失归档当成成功。
    while true; do
      save_snapshot
      sleep 86400 &
      wait "$!"
    done
    ;;
  list)
    for file in /archives/*/checksum; do
      if [ -f "$file" ]; then basename "$(dirname "$file")"; fi
    done
    ;;
  restore)
    # 只在本机 PostgreSQL 容器内经维护套接字新建空库。恢复失败保留原库和现场，绝不清理原对象。
    printf '%s\n' "$2" | grep -Eq '^[0-9]{8}T[0-9]{6}Z-[a-f0-9-]{36}$'
    cd "/archives/$2"
    sha256sum -c checksum >/dev/null
    copy="qihe_restore_$(tr -d '-' </proc/sys/kernel/random/uuid)"
    createdb -U postgres -O qihe_service -T template0 "$copy"
    pg_restore -U postgres --role=qihe_service --single-transaction --exit-on-error \
      --no-owner --no-acl -d "$copy" data.dump
    printf '%s\n' "$copy"
    ;;
  *) exit 2 ;;
esac
