import { create } from "zustand";
import { persist } from "zustand/middleware";

interface CityState {
  cityId: string | "all";
  setCity: (id: string | "all") => void;
}

export const useCityStore = create<CityState>()(
  persist(
    (set) => ({
      cityId: "msk",
      setCity: (id) => set({ cityId: id }),
    }),
    { name: "hl_city" },
  ),
);
