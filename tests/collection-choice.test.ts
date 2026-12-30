import { expect, it } from 'vitest'
import {
  resolveCollectionChoice,
  unfiledCollection,
} from '../src/domain/items/collection-choice'

const saved = { id: 'saved-unfiled-collection', name: 'UNFILED' }
const food = { id: 'food-collection', name: 'Food' }

it('resolves a saved Unfiled collection before the no-membership choice', () => {
  expect(
    resolveCollectionChoice('  uNfIlEd ', [unfiledCollection, saved, food])?.id,
  ).toBe(saved.id)
})
it('keeps blank input as no membership even when Unfiled is a saved name', () => {
  expect(resolveCollectionChoice('  ', [saved, food])?.id).toBe('')
})
it('uses the Unfiled label as a fallback when no saved name matches it', () => {
  expect(resolveCollectionChoice('unFILED', [food])?.id).toBe('')
})
it('reuses other trimmed names and leaves unmatched names for creation', () => {
  expect(resolveCollectionChoice('  FOOD ', [food])?.id).toBe(food.id)
  expect(resolveCollectionChoice('Baking ideas', [food])).toBeUndefined()
})
