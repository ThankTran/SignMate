FROM node:22-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --include=optional
COPY . .
ENV VITE_API_BASE_URL=/ VITE_USE_MOCK=false VITE_DEMO=false VITE_VIDEO_CALL_MODE=real
RUN npm run build

FROM nginx:alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
