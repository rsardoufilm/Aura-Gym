// @vitest-environment happy-dom
// The web Home is a personal training dashboard. Legacy membership-card data must never surface.
import React, { act } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createRoot } from 'react-dom/client'
import { useStore } from '../store/useStore.js'
import Home from './Home.jsx'

vi.mock('react-router-dom', () => ({ useNavigate: () => vi.fn() }))
vi.mock('../sheets.jsx', () => ({
  starterPlanSheet: vi.fn(), bwSheet: vi.fn(), goalSheet: vi.fn(), dayOverrideSheet: vi.fn(),
  calendarSheet: vi.fn(), startFlow: vi.fn(), bwDeltaColor: () => '', weighInsSheet: vi.fn(),
}))

let host, root
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true
  host = document.createElement('div')
  document.body.appendChild(host)
  root = createRoot(host)
  useStore.setState(s => ({
    S: {
      ...s.S,
      routines: [], workouts: [], bodyweight: [], dayPlan: {}, week: {},
      active: null, modules: undefined, homeMuscleSets: false,
      checkIn: true,
      gymCards: [{ id: 'legacy-card', label: 'Antigo', value: '123456' }],
      lastGymCardId: 'legacy-card',
    },
    user: null,
  }))
})
afterEach(() => { act(() => root.unmount()); host.remove() })

describe('Home personal experience', () => {
  it('never renders membership-card check-in from legacy profile data', () => {
    act(() => root.render(<Home />))
    expect(host.querySelector('.checkin-card')).toBeNull()
    expect(host.textContent).not.toMatch(/check in|membership card/i)
  })

  it.each([
    ['a routine with exercises', [{ id: '0025' }]],
    ['an empty routine', []],
  ])('renders Home for %s without a missing exCount reference', (_label, exercises) => {
    const weekday = new Date().getDay()
    useStore.setState(state => ({
      S: {
        ...state.S,
        routines: [{ id: 'home-regression', name: 'Rotina de teste', emoji: null, ex: exercises }],
        week: { ...state.S.week, [weekday]: ['home-regression'] },
        dayPlan: {},
        workouts: [],
        bodyweight: [],
        active: null,
      },
    }))

    // React would throw the ReferenceError here before the formatter import was fixed.
    act(() => root.render(<Home />))
    expect(host.querySelector('.home-hero')).not.toBeNull()
    expect(host.querySelector('.home-hero-sub')?.textContent).toBeTruthy()
    expect(host.textContent).toContain('Rotina de teste')
  })
})
