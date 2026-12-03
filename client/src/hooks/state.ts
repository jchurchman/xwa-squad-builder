import { useDispatch, useSelector } from 'react-redux';

import { store } from '@/state';

import type { TypedUseSelectorHook } from 'react-redux';

import type { RootState } from '@/types/state';

type AppDispatch = typeof store.dispatch;

export const useAppDispatch = () => useDispatch<AppDispatch>();
export const useAppSelector: TypedUseSelectorHook<RootState> = useSelector;
