FROM node:22-alpine
WORKDIR /app
COPY . .
ENV PORT=7860
EXPOSE 7860
USER node
CMD ["node", "src/server.ts"]
