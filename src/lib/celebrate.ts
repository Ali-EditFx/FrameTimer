/** احتفال قصير بإنجاز أو هدف: يظهر فوق البرنامج ويختفي وحده. */
import { create } from 'zustand';

interface Party { id: number; title: string; icon?: string; color?: string; points?: number }
export const useCelebrate = create<{ party: Party | null }>()(() => ({ party: null }));
export const celebrate = (title: string, icon?: string, color?: string, points?: number): void => useCelebrate.setState({ party: { id: Date.now(), title, icon, color, points } });
