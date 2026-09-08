import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import Brand from './Brand'

describe('Brand', () => {
  it('renders the compact KET black and IT mint wordmark', () => {
    render(<MemoryRouter><Brand /></MemoryRouter>)
    const brand = screen.getByRole('link', { name: 'KETIT' })
    expect(brand).toHaveTextContent('KETIT')
    expect(brand.querySelector('.text-brand-green')).toHaveTextContent('IT')
    expect(brand).not.toHaveTextContent('K-Ticket + IT')
  })

  it('adds the tagline only to the full lockup', () => {
    render(<MemoryRouter><Brand variant="full" size="large" /></MemoryRouter>)
    expect(screen.getByText('K-Ticket + IT')).toBeInTheDocument()
  })
})
