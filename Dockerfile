# PAM on Azure Container Apps. Built by deploy-pam.ps1. No database or settings file is copied in: the database is mounted
# read-only at /seed and copied to local disk by docker-entrypoint.sh.
# The image comes from the public copy of the Docker Official Images on AWS, which has no Docker Hub pull limit.
FROM public.ecr.aws/docker/library/node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json tsconfig.json ./
RUN npm ci --no-audit --no-fund
COPY src src
RUN npm run build && npm prune --omit=dev

FROM public.ecr.aws/docker/library/node:24-bookworm-slim
WORKDIR /app
COPY package.json docker-entrypoint.sh refresh-test-requests.cjs ./
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/dist dist
COPY docs/reference/lov docs/reference/lov
# The script may have Windows line endings in a Windows checkout.
RUN sed -i 's/\r$//' docker-entrypoint.sh && mkdir /data && chown node:node /data
# NODE_ENV is not set to production here: PAM refuses that outside its Production deployment.
ENV PORT=3000 PAM_DB_PATH=/data/pam.db
USER node
EXPOSE 3000
ENTRYPOINT ["sh", "/app/docker-entrypoint.sh"]
