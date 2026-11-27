import React, {useState} from 'react';
import {QUIZ_QUESTIONS} from '../data/seedData';
import {tr} from '../i18n/translations';
import type {Lang} from '../types';

interface SpotScamTabProps {
  lang: Lang;
}

export const SpotScamTab: React.FC<SpotScamTabProps> = ({lang}) => {
  const [idx, setIdx] = useState(0);
  const [score, setScore] = useState(0);
  const [answered, setAnswered] = useState<boolean | null>(null);

  const done = idx >= QUIZ_QUESTIONS.length;
  const current = QUIZ_QUESTIONS[idx];

  const handleAnswer = (guessScam: boolean) => {
    if (answered !== null || !current) return;
    const isCorrect = guessScam === current.isScam;
    if (isCorrect) setScore((s) => s + 1);
    setAnswered(isCorrect);
  };

  const handleNext = () => {
    setAnswered(null);
    setIdx((i) => i + 1);
  };

  const handleReset = () => {
    setIdx(0);
    setScore(0);
    setAnswered(null);
  };

  return (
    <section className="enter">
      <div className="card" style={{maxWidth: 640, margin: 'auto'}}>
        <h2>{tr('Spot-the-Scam Sandbox', lang)}</h2>
        <p className="sub">
          <span className="tag">{tr('Synthetic practice cases', lang)}</span>{' '}
          {tr('— all invented for training.', lang)}
        </p>

        {done ? (
          <div>
            <div className="lvl">
              {tr('You scored', lang)} {score}/{QUIZ_QUESTIONS.length}
            </div>
            <div className="row">
              <button type="button" className="btn" onClick={handleReset}>
                {tr('Try again', lang)}
              </button>
            </div>
          </div>
        ) : (
          <div>
            <p style={{fontSize: 17, fontWeight: 600}}>{current.prompt}</p>
            <div className="row">
              <button
                type="button"
                className="btn"
                disabled={answered !== null}
                onClick={() => handleAnswer(true)}
              >
                {tr('Scam signal', lang)}
              </button>
              <button
                type="button"
                className="btn g"
                disabled={answered !== null}
                onClick={() => handleAnswer(false)}
              >
                {tr('Looks okay', lang)}
              </button>
            </div>

            {answered !== null && (
              <>
                <div className="fb">
                  <b>{answered ? tr('✅ Correct.', lang) : tr('❌ Not quite.', lang)}</b>{' '}
                  {current.explanation}
                </div>
                <div className="row">
                  <button type="button" className="btn" onClick={handleNext}>
                    {tr('Next', lang)}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </section>
  );
};
