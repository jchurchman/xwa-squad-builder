import { message } from 'antd';
import { useCallback } from 'react';

import { useSquad } from '@/hooks/useSquad';
import { useTypedParams } from '@/hooks/useTypedParams';
import { LIST_TEXT_COPIED, LIST_TEXT_COPY_FAILED } from '@/strings/listText';

import { listToText } from './listText';

/**
 * Copies the list as plain text. Render `contextHolder` to show whether the copy worked.
 */
export function useCopyListText() {
  const { faction } = useTypedParams();
  const { format, points, squad } = useSquad();
  const [messageApi, contextHolder] = message.useMessage();

  const copyListText = useCallback(() => {
    navigator.clipboard
      .writeText(listToText({ faction, format, points, squad }))
      .then(() => messageApi.success(LIST_TEXT_COPIED))
      .catch(() => messageApi.error(LIST_TEXT_COPY_FAILED));
  }, [faction, format, messageApi, points, squad]);

  return { contextHolder, copyListText };
}
