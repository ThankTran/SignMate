package com.signmate.domain;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "game_practice_sessions")
public class GamePracticeSession {
    public enum Game { MATCHING, CONTEXT, GUESS_MEANING, FIND_SIGN }

    public enum Status { IN_PROGRESS, COMPLETED, ABANDONED }

    @Id
    public UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id")
    public AppUser user;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 32)
    public Game game;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 16)
    public Status status = Status.IN_PROGRESS;

    @Column(nullable = false, columnDefinition = "text")
    public String planJson;

    public int totalRounds;
    public int completedRounds;
    public int firstTryCorrect;
    public int wrongAttempts;

    @Column(nullable = false)
    public Instant startedAt;

    public Instant finishedAt;
}
