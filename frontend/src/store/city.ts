import { create } from "zustand";
import { persist } from "zustand/middleware";

interface CityState {
  cityId: string | "all";
  cityName: string | null;
  setCity: (id: string | "all", name?: string) => void;
}

const VORONEZH_ID = "00000004-0000-0000-0000-000000000001";
const VORONEZH_NAME = "Воронеж";

export const useCityStore = create<CityState>()(
  persist(
    (set) => ({
      cityId: VORONEZH_ID,
      cityName: VORONEZH_NAME,
      setCity: (id, name) => set({ cityId: id, cityName: name ?? null }),
    }),
    {
      name: "hl_city",
      onRehydrateStorage: () => (state) => {
        if (state && (state.cityId === "msk" || state.cityId === "all")) {
          state.cityId = VORONEZH_ID;
          state.cityName = VORONEZH_NAME;
        }
      },
    },
  ),
);
