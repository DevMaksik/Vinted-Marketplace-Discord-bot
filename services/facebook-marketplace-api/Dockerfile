FROM mcr.microsoft.com/playwright/python:v1.49.1-jammy

WORKDIR /app
COPY requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt
COPY app.py ./

ENV FACEBOOK_MARKETPLACE_HOST=0.0.0.0
ENV FACEBOOK_MARKETPLACE_PORT=8000

CMD ["python", "app.py"]
