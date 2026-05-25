# Offline Speech Models

Put the Vosk Chinese offline model in this directory.

Expected default path:

```text
backend/models/vosk-model-small-cn-0.22
```

Recommended model for the competition demo:

```text
vosk-model-small-cn-0.22
```

Download it from the official Vosk model page:

```text
https://alphacephei.com/vosk/models
```

After extracting, the directory should look like:

```text
backend/models/vosk-model-small-cn-0.22/
├─ am/
├─ conf/
├─ graph/
└─ ivector/
```

Restart the Spring Boot backend after placing the model.
