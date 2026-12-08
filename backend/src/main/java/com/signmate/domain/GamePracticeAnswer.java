package com.signmate.domain;

import jakarta.persistence.*;
import java.util.UUID;

@Entity
@Table(name = "game_practice_answers")
public class GamePracticeAnswer {
    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    public UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "session_id")
    public GamePracticeSession session;

    @Column(nullable = false)
    public UUID requestId;

    @Column(nullable = false)
    public UUID questionId;

    @Column(nullable = false)
    public UUID optionId;

    public int attemptNumber;
    public boolean correct;
}
