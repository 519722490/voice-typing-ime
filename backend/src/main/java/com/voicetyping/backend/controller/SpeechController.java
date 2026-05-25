package com.voicetyping.backend.controller;

import com.voicetyping.backend.dto.SpeechModeResponse;
import com.voicetyping.backend.dto.TranscriptionResponse;
import com.voicetyping.backend.service.OfflineSpeechTranscriptionService;
import java.util.List;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.http.HttpStatus;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/speech")
public class SpeechController {

    private final OfflineSpeechTranscriptionService offlineTranscriptionService;

    public SpeechController(OfflineSpeechTranscriptionService offlineTranscriptionService) {
        this.offlineTranscriptionService = offlineTranscriptionService;
    }

    @GetMapping("/modes")
    public List<SpeechModeResponse> modes() {
        return List.of(
                new SpeechModeResponse("browser", "Browser Web Speech API", true),
                new SpeechModeResponse("offline", "Offline Vosk model", offlineTranscriptionService.isAvailable()),
                new SpeechModeResponse("cloud", "Cloud ASR service", false)
        );
    }

    @PostMapping("/transcriptions")
    public TranscriptionResponse createTranscription(
            @RequestParam("audio") MultipartFile audio,
            @RequestParam(value = "mode", defaultValue = "offline") String mode,
            @RequestParam(value = "scenario", defaultValue = "general") String scenario
    ) {
        if (audio.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Audio file is required.");
        }

        if (!"offline".equals(mode)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Only offline mode is supported.");
        }

        return offlineTranscriptionService.transcribe(audio, scenario);
    }
}
