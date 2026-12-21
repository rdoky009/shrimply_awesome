FROM node:24-bookworm-slim

WORKDIR /app

COPY docker/entrypoint.sh /usr/local/bin/entrypoint.sh

ENTRYPOINT ["sh", "/usr/local/bin/entrypoint.sh"]
