package com.voicetyping.backend.dto;

public record SpeechModeResponse(
        String key,
        String label,
        boolean available
) {
}
