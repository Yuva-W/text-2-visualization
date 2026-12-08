import getResponse, { generateQuiz } from "./aiService.js";

export async function buildStudyReview(quiz, attempt, context) {
    const originalItems = quiz.questions.map((question) => ({
        concept: question.concept || quiz.topic || quiz.title,
        prompt: question.prompt,
    }));
    const missed = quiz.questions.flatMap((question, index) => {
        const result = attempt.results[index];
        if (!result || result.correct) return [];
        return [{
            ...originalItems[index],
            selected: question.options[result.selectedIndex],
            correct: question.options[question.correctIndex],
            reason: question.explanation,
        }];
    });

    if (!missed.length) {
        const error = new Error(
            "This attempt has no missed concepts to review."
        );
        error.status = 400;
        throw error;
    }

    const lesson = context.explanation.slice(0, 14000);
    const reviewVisual = await getResponse([{
        role: "user",
        content: `Teach the missed concepts using one small labeled diagram and a worked example. Describe how to read the diagram in the summary. Ground the example in the lesson.\nStudent's question: ${context.sourceQuestion.slice(0, 8000)}\nLesson: ${lesson}\nMissed items: ${JSON.stringify(missed)}`,
    }], { language: quiz.language, visualType: "diagram" }, false);
    if (reviewVisual.type !== "diagram") {
        throw new Error("A review diagram could not be generated. Please try again.");
    }

    const followUp = await generateQuiz({
        ...context,
        language: quiz.language,
        count: originalItems.length,
        previousQuestions: originalItems,
    });
    return { reviewVisual, followUp };
}
