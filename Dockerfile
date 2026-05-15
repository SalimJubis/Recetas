FROM node:20-bookworm-slim

WORKDIR /app

COPY package.json /app/package.json
RUN npm install --omit=dev

COPY server.js /app/server.js
COPY recetas_app.html /app/recetas_app.html
COPY seed_data.json /app/seed_data.json

ENV PORT=3000
ENV DB_PATH=/app/data/recetas.sqlite

EXPOSE 3000

CMD ["npm", "start"]
