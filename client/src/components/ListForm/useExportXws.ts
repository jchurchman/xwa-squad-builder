import { message } from 'antd';
import { useCallback } from 'react';

import { useSquad } from '@/hooks/useSquad';
import { useTypedParams } from '@/hooks/useTypedParams';
import { XWS_COPIED, XWS_COPY_FAILED, XWS_FILE_NAME } from '@/strings/listText';

import { listToXws } from './listXws';

/**
 * Copies the list as XWS JSON or downloads it as a file. Render `contextHolder` to show whether the
 * copy worked. `canExport` is false until the cards and points have loaded.
 */
export function useExportXws() {
  const { faction } = useTypedParams();
  const { isLoading, points, squad } = useSquad();
  const [messageApi, contextHolder] = message.useMessage();

  const getJson = useCallback(
    () => JSON.stringify(listToXws({ faction, points, squad }), null, 2),
    [faction, points, squad]
  );

  const copyXws = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(getJson());
      void messageApi.success(XWS_COPIED);
    } catch {
      void messageApi.error(XWS_COPY_FAILED);
    }
  }, [getJson, messageApi]);

  const downloadXws = useCallback(() => {
    const url = URL.createObjectURL(new Blob([getJson()], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = XWS_FILE_NAME;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => {
      URL.revokeObjectURL(url);
    }, 0);
  }, [getJson]);

  return { canExport: !isLoading, contextHolder, copyXws, downloadXws };
}
