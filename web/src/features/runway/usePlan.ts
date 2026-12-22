import { useReducer } from 'react'
import type { Team } from '../../engine/types.ts'
import { planReducer, startPlan } from './plan.ts'

export const usePlan = (teams: Team[]) => useReducer(planReducer(teams), startPlan())
