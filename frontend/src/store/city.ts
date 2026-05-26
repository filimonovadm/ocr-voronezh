import { create } from "zustand";
import { persist } from "zustand/middleware";

interface CityState {
  cityId: string | "all";
  cityName: string | null;
  setCity: (id: string | "all", name?: string) => void;
}

export const useCityStore = create<CityState>()(
  persist(
    (set) => ({
      cityId: "all",
      cityName: null,
      setCity: (id, name) => set({ cityId: id, cityName: name ?? null }),
    }),
    {
      name: "hl_city",
      onRehydrateStorage: () => (state) => {
        if (state && state.cityId === "msk") {
          state.cityId = "all";
          state.cityName = null;
        }
      },
    },
  ),
);
