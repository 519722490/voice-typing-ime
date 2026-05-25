package com.voicetyping.backend.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.voicetyping.backend.dto.TranscriptionResponse;
import jakarta.annotation.PreDestroy;
import java.io.BufferedInputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Instant;
import javax.sound.sampled.AudioFormat;
import javax.sound.sampled.AudioInputStream;
import javax.sound.sampled.AudioSystem;
import javax.sound.sampled.UnsupportedAudioFileException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import org.vosk.Model;
import org.vosk.Recognizer;

@Service
public class OfflineSpeechTranscriptionService {

    private final ObjectMapper objectMapper;
    private final Path modelPath;
    private volatile Model model;

    public OfflineSpeechTranscriptionService(
            @Value("${app.speech.offline.model-path}") String modelPath
    ) {
        this.objectMapper = new ObjectMapper();
        this.modelPath = Path.of(modelPath);
    }

    public boolean isAvailable() {
        return Files.isDirectory(modelPath);
    }

    public TranscriptionResponse transcribe(MultipartFile audio, String scenario) {
        if (!isAvailable()) {
            throw new ResponseStatusException(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Offline speech model is missing. Put a Vosk model under " + modelPath + "."
            );
        }

        try (AudioInputStream audioInputStream = openPcmAudioStream(audio);
             Recognizer recognizer = new Recognizer(getModel(), audioInputStream.getFormat().getSampleRate())) {
            byte[] buffer = new byte[4096];
            int bytesRead;

            while ((bytesRead = audioInputStream.read(buffer)) >= 0) {
                recognizer.acceptWaveForm(buffer, bytesRead);
            }

            String text = extractText(recognizer.getFinalResult());

            return new TranscriptionResponse(
                    text,
                    "offline-vosk",
                    normalizeScenario(scenario),
                    audio.getSize(),
                    Instant.now()
            );
        } catch (UnsupportedAudioFileException exception) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Only PCM WAV audio is supported by offline recognition.",
                    exception
            );
        } catch (IOException exception) {
            throw new ResponseStatusException(
                    HttpStatus.INTERNAL_SERVER_ERROR,
                    "Failed to read uploaded audio.",
                    exception
            );
        }
    }

    @PreDestroy
    public void closeModel() {
        if (model != null) {
            model.close();
        }
    }

    private AudioInputStream openPcmAudioStream(MultipartFile audio)
            throws IOException, UnsupportedAudioFileException {
        AudioInputStream sourceStream = AudioSystem.getAudioInputStream(
                new BufferedInputStream(audio.getInputStream())
        );
        AudioFormat format = sourceStream.getFormat();

        if (format.getEncoding() != AudioFormat.Encoding.PCM_SIGNED
                || format.getSampleSizeInBits() != 16
                || format.getChannels() != 1
                || format.isBigEndian()) {
            sourceStream.close();
            throw new UnsupportedAudioFileException("Expected 16-bit little-endian mono PCM WAV.");
        }

        return sourceStream;
    }

    private Model getModel() throws IOException {
        Model currentModel = model;

        if (currentModel != null) {
            return currentModel;
        }

        synchronized (this) {
            if (model == null) {
                model = new Model(modelPath.toString());
            }

            return model;
        }
    }

    private String extractText(String resultJson) throws IOException {
        JsonNode root = objectMapper.readTree(resultJson);
        String text = root.path("text").asText("").trim();

        if (text.isBlank()) {
            return "未识别到清晰语音，请靠近麦克风后重试。";
        }

        return text;
    }

    private String normalizeScenario(String scenario) {
        if (scenario == null || scenario.isBlank()) {
            return "general";
        }

        return scenario.trim();
    }
}
