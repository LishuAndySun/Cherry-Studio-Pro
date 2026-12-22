import { LocalRuntimeDriver } from './LocalRuntimeDriver'
import { PiDurableRuntimeDriver } from './piDurable/PiDurableRuntimeDriver'
import { runtimeDriverRegistry } from './registry'

/** Register every built-in runtime at the AgentSessionRuntimeService lifecycle boundary. */
export function registerRuntimeDrivers(): void {
  runtimeDriverRegistry.register(new LocalRuntimeDriver())
  runtimeDriverRegistry.register(new PiDurableRuntimeDriver())
}
