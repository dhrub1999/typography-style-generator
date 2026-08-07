import type { VariableRow } from '../shared/messages'

/**
 * Reads local Variables into flat rows for the UI (SPEC §2).
 *
 * Only STRING and FLOAT are returned — COLOR and BOOLEAN can't describe
 * typography, and shipping them would just make the pickers noisier.
 *
 * Values are resolved in each collection's *default* mode. Variable modes are
 * explicitly out of scope (SPEC §8), so picking one mode deliberately rather
 * than silently reading whichever came first is the honest version.
 */
export async function readVariableRows(): Promise<VariableRow[]> {
  const collections = await figma.variables.getLocalVariableCollectionsAsync()
  const variables = await figma.variables.getLocalVariablesAsync()

  const defaultModeByCollection = new Map(
    collections.map((collection) => [collection.id, collection.defaultModeId]),
  )
  const nameByCollection = new Map(collections.map((collection) => [collection.id, collection.name]))

  const rows: VariableRow[] = []
  for (const variable of variables) {
    if (variable.resolvedType !== 'STRING' && variable.resolvedType !== 'FLOAT') continue

    const modeId = defaultModeByCollection.get(variable.variableCollectionId)
    if (!modeId) continue

    const value = await resolveValue(variable.valuesByMode[modeId])
    if (typeof value !== 'string' && typeof value !== 'number') continue

    rows.push({
      id: variable.id,
      name: variable.name,
      resolvedType: variable.resolvedType,
      collectionId: variable.variableCollectionId,
      collectionName: nameByCollection.get(variable.variableCollectionId) ?? '',
      value,
    })
  }
  return rows
}

/** Follows alias chains, giving up rather than looping on a cycle. */
async function resolveValue(value: VariableValue | undefined, depth = 0): Promise<VariableValue | undefined> {
  if (depth > 10) return undefined
  if (!isAlias(value)) return value

  const target = await figma.variables.getVariableByIdAsync(value.id)
  if (!target) return undefined

  const collection = await figma.variables.getVariableCollectionByIdAsync(target.variableCollectionId)
  if (!collection) return undefined

  return resolveValue(target.valuesByMode[collection.defaultModeId], depth + 1)
}

function isAlias(value: VariableValue | undefined): value is VariableAlias {
  return typeof value === 'object' && value !== null && 'type' in value && value.type === 'VARIABLE_ALIAS'
}
