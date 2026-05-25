package com.voicetyping.backend.dto;

import java.time.Instant;

public record TranscriptionResponse(
        String text,
        String provider,
        String scenario,
        long audioSize,
        Instant createdAt
) {
}
