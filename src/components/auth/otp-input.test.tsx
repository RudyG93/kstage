// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { OtpInput } from './otp-input'

afterEach(cleanup)
const boxes = () => screen.getAllByRole('textbox')
const code = (root: HTMLElement) => root.querySelector<HTMLInputElement>('[name=token]')!.value

it('le code proposé par le téléphone remplit toutes les cases', () => {
  const { container } = render(<OtpInput name="token" />)
  // Sans limite sur la première : le navigateur coupait le code à son premier chiffre.
  expect(boxes()[0]).not.toHaveAttribute('maxlength')
  fireEvent.change(boxes()[0], { target: { value: '482913' } })
  expect(code(container)).toBe('482913')
  expect(boxes()[5]).toHaveFocus()
})

it('à la main, un chiffre par case', () => {
  const { container } = render(<OtpInput name="token" />)
  fireEvent.change(boxes()[0], { target: { value: '4' } })
  expect(boxes()[1]).toHaveFocus()
  fireEvent.change(boxes()[1], { target: { value: '8' } })
  // Retaper dans une case pleine remplace son chiffre.
  fireEvent.change(boxes()[0], { target: { value: '47' } })
  expect(code(container)).toBe('78')
})
