import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from './App'

describe('App', () => {
  it('renders the GETIT wordmark', () => {
    render(<App />)
    expect(screen.getAllByText('GETIT').length).toBeGreaterThan(0)
  })
})
