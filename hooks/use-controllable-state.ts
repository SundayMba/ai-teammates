"use client"

import { useCallback, useEffect, useRef, useState } from "react"

type UseControllableStateParams<T> = {
  /** The controlled value. When defined, the component is controlled. */
  prop?: T
  /** The initial value when uncontrolled. */
  defaultProp: T
  /** Called whenever the value changes, controlled or not. */
  onChange?: (value: T) => void
}

type SetValue<T> = (next: T | ((previous: T) => T)) => void

/**
 * State that can be controlled by a parent (`prop` + `onChange`) or managed
 * internally (`defaultProp`). Same API as Radix's useControllableState, so the
 * project needs no Radix dependency.
 */
export function useControllableState<T>({
  prop,
  defaultProp,
  onChange,
}: UseControllableStateParams<T>): [T, SetValue<T>] {
  const [uncontrolledValue, setUncontrolledValue] = useState(defaultProp)
  const isControlled = prop !== undefined
  const value = isControlled ? prop : uncontrolledValue

  // Keep the latest onChange without re-creating setValue on every render.
  const onChangeRef = useRef(onChange)
  useEffect(() => {
    onChangeRef.current = onChange
  })

  const setValue = useCallback<SetValue<T>>(
    (next) => {
      const resolved =
        typeof next === "function"
          ? (next as (previous: T) => T)(value)
          : next
      if (!isControlled) setUncontrolledValue(resolved)
      if (resolved !== value) onChangeRef.current?.(resolved)
    },
    [isControlled, value]
  )

  return [value, setValue]
}
