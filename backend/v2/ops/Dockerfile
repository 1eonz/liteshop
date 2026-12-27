# 构建上下文只由 tools.release 的白名单生成。依赖阶段断网且不把 wheel 或检查工具带入运行层。
FROM python:3.12-slim-bookworm AS packages
WORKDIR /build
COPY requirements.txt ./
COPY wheels/ /wheels/
RUN python -m pip install --disable-pip-version-check --no-cache-dir --no-index \
    --only-binary=:all: --find-links=/wheels -r requirements.txt && python -m pip check

FROM python:3.12-slim-bookworm
COPY --from=packages /usr/local/ /usr/local/
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1
WORKDIR /app/backend/v2
COPY src/ /app/
# 构建标识放在无密钥的元数据中。启动与回退同时核对标识、数据库兼容版本及宿主机登记的镜像 ID。
ARG TAG
ARG PROFILE
ARG SCHEMA_HEAD
LABEL io.qihe.tag=$TAG io.qihe.profile=$PROFILE io.qihe.head=$SCHEMA_HEAD
USER 10001:10001
ENTRYPOINT ["python", "-m", "tools.hosted"]
CMD ["serve"]
