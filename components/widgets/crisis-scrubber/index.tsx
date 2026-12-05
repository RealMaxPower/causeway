"use client";

import { useId, useState } from "react";
import styles from "./crisis-scrubber.module.css";
import { EPISODES, STAGE_NAMES } from "./data";

interface CrisisScrubberProps {
  defaultEpisode?: string;
}

export function CrisisScrubber({ defaultEpisode = EPISODES[0].name }: CrisisScrubberProps) {
  const id = useId();
  const [episode, setEpisode] = useState(EPISODES.find((item) => item.name === defaultEpisode) ?? EPISODES[0]);
  const [stage, setStage] = useState(0);
  const current = episode.stages[stage];

  return (
    <section className={styles.widget} aria-labelledby={id + "-title"}>
      <div className={styles.head}>
        <h3 id={id + "-title"}>Replay a crisis</h3>
        <div className={styles.episodeBtns} role="group" aria-label="Choose an episode">
          {EPISODES.map((item) => (
            <button
              key={item.name}
              type="button"
              aria-pressed={episode === item}
              onClick={() => {
                setEpisode(item);
                setStage(0);
              }}
            >
              {item.name}
            </button>
          ))}
        </div>
        <p>{episode.blurb}</p>
      </div>

      <fieldset className={styles.scrubber}>
        <legend>Choose a stage</legend>
        <div className={styles.stages}>
          {STAGE_NAMES.map((name, index) => (
            <label key={name}>
              <input
                type="radio"
                name={id + "-stage"}
                checked={index === stage}
                onChange={() => setStage(index)}
              />
              {name}
            </label>
          ))}
        </div>
      </fieldset>

      <div role="status">
        <h4 className={styles.window}>{current.window}</h4>
        <div className={styles.body}>
          <div>
            <h4>What people saw</h4>
            <p>{current.visible}</p>
          </div>
          <div>
            <h4>How funding and prices moved</h4>
            <p>{current.underneath}</p>
          </div>
        </div>
        <div className={styles.evidence}>
          <h4>Evidence to check</h4>
          <p>{current.evidence}</p>
        </div>
      </div>
    </section>
  );
}
