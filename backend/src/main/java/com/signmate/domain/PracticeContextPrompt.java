package com.signmate.domain;

import jakarta.persistence.*;

@Entity
@Table(name = "practice_context_prompts")
public class PracticeContextPrompt {
    @Id
    public Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "question_id")
    public Question question;

    @Column(nullable = false, length = 250)
    public String prompt;

    @Column(nullable = false, length = 500)
    public String explanation;

    public boolean active;
}
