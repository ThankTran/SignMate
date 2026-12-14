// The latest server exam can be a completed or abandoned session.
export function resumableAiPracticeExam(exam) {
  if (
    !exam ||
    !Array.isArray(exam.questions) ||
    !Number.isInteger(exam.currentQuestion) ||
    exam.currentQuestion < 0
  )
    return null;
  return exam.questions[exam.currentQuestion] ? exam : null;
}
