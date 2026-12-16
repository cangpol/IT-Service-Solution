# IT Helpdesk frontend for the UPITRA VPS: build the React app, serve it with nginx.
# Build context: helpdesk-v2/frontend (see deploy/docker-compose.yml).
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

FROM nginx:1.27-alpine
COPY --from=build /app/dist /usr/share/nginx/html
RUN printf '%s\n' \
  'server {' \
  '    listen 80;' \
  '    server_name _;' \
  '    root /usr/share/nginx/html;' \
  '    server_tokens off;' \
  '    location /assets/ {' \
  '        add_header Cache-Control "public, max-age=31536000, immutable";' \
  '        try_files $uri =404;' \
  '    }' \
  '    location = /index.html {' \
  '        add_header Cache-Control "no-cache";' \
  '    }' \
  '    location / {' \
  '        try_files $uri $uri/ /index.html;' \
  '    }' \
  '}' > /etc/nginx/conf.d/default.conf
