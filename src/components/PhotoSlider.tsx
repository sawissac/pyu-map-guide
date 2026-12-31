import type { ComponentProps, CSSProperties } from 'react'
import './PhotoSlider.css'

type PhotoSliderProps = Omit<ComponentProps<'input'>, 'type' | 'value' | 'onChange' | 'className' | 'style' | 'min' | 'max'> & {
  label: string
  value: number
  min: number
  max: number
  /** Where the bar starts to fill from. The lowest value, unless there is a middle to go back to. */
  from?: number
  /** The value as it is read out. */
  text: string
  onValue: (value: number) => void
}

/** One setting of a photo, with its value beside its name. */
export function PhotoSlider({ label, value, min, max, from = min, text, onValue, step = 0.01, ...props }: PhotoSliderProps) {
  const share = (at: number) => (at - min) / (max - min)
  const fill = { '--start': Math.min(share(from), share(value)), '--end': Math.max(share(from), share(value)) } as CSSProperties
  return (
    <label className="photo-slider" style={fill}>
      <span className="photo-slider__label">{label}</span>
      <output className="photo-slider__value">{text}</output>
      <input
        className="photo-slider__input"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-valuetext={text}
        onChange={(event) => onValue(event.target.valueAsNumber)}
        {...props}
      />
    </label>
  )
}
