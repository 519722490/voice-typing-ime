# Voice Typing Backend

Spring Boot backend for the voice typing input method project.

## Tech Stack

- Java 17
- Spring Boot 4
- Maven
- Spring Web MVC
- Spring Validation
- Spring Boot Actuator

## Development

```powershell
mvn spring-boot:run
```

The backend starts on:

```text
http://localhost:8080
```

## APIs

```text
GET  /api/health
GET  /api/speech/modes
POST /api/speech/transcriptions
```

## Offline Recognition

The backend uses Vosk for offline speech recognition.

Place the Chinese model at:

```text
backend/models/vosk-model-small-cn-0.22
```

Then restart Spring Boot. `GET /api/speech/modes` will report:

```text
offline: available=true
```
