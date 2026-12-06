import { useId } from "react";
import styles from "./scenario-options.module.css";

interface ScenarioOptionsProps<Id extends string> {
  legend: string;
  options: readonly { id: Id; label: string }[];
  value: Id;
  onChange: (id: Id) => void;
}

export function ScenarioOptions<Id extends string>({ legend, options, value, onChange }: ScenarioOptionsProps<Id>) {
  const name = useId();

  return (
    <fieldset className={styles.fieldset}>
      <legend>{legend}</legend>
      <div className={styles.options}>
        {options.map(({ id, label }) => (
          <label key={id} className={styles.option}>
            <input type="radio" name={name} checked={value === id} onChange={() => onChange(id)} />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
