import { useCallback, useState } from 'react';
import { createSearchParams, useNavigate } from 'react-router';

import { FORMAT_PARAM, LIST_PARAM } from '@/constants';
import { useTypedParams } from '@/hooks/useTypedParams';
import {
  IMPORT_ERROR_INVALID_JSON,
  IMPORT_ERROR_NO_PILOTS,
  IMPORT_ERROR_UNKNOWN_FACTION,
} from '@/strings/listText';

import { XWS_IMPORT_ERROR, xwsToListUrl } from './listXwsImport';

import type { XwsImportError } from './listXwsImport';

const ERROR_LABELS: Record<XwsImportError, string> = {
  [XWS_IMPORT_ERROR.INVALID_JSON]: IMPORT_ERROR_INVALID_JSON,
  [XWS_IMPORT_ERROR.NO_PILOTS]: IMPORT_ERROR_NO_PILOTS,
  [XWS_IMPORT_ERROR.UNKNOWN_FACTION]: IMPORT_ERROR_UNKNOWN_FACTION,
};

/**
 * Imports pasted XWS as the current list by navigating to the XWS faction's page with the list in
 * the URL, so it loads like a shared link. `open`, `setText` and `error` drive the import modal.
 */
export function useImportXws() {
  const navigate = useNavigate();
  const { format, lang } = useTypedParams();
  const [isOpen, setIsOpen] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | undefined>(undefined);

  const open = useCallback(() => {
    setText('');
    setError(undefined);
    setIsOpen(true);
  }, []);

  const close = useCallback(() => {
    setIsOpen(false);
  }, []);

  const submit = useCallback(() => {
    const result = xwsToListUrl(text);
    if (!result.ok) {
      setError(ERROR_LABELS[result.error]);
      return;
    }
    setIsOpen(false);
    void navigate({
      pathname: `/${lang}/${result.faction}`,
      search: createSearchParams({ [FORMAT_PARAM]: format, [LIST_PARAM]: result.param }).toString(),
    });
  }, [format, lang, navigate, text]);

  const changeText = useCallback((value: string) => {
    setText(value);
    setError(undefined);
  }, []);

  return { changeText, close, error, isOpen, open, submit, text };
}
