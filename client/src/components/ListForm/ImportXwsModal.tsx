import { Alert, Input, Modal } from 'antd';

import {
  IMPORT_XWS,
  IMPORT_XWS_CONFIRM,
  IMPORT_XWS_PLACEHOLDER,
  IMPORT_XWS_REPLACES,
} from '@/strings/listText';

import type { useImportXws } from './useImportXws';

interface ImportXwsModalProps {
  importXws: ReturnType<typeof useImportXws>;
}

export function ImportXwsModal({ importXws }: ImportXwsModalProps) {
  return (
    <Modal
      okButtonProps={{ disabled: importXws.text.trim() === '' }}
      okText={IMPORT_XWS_CONFIRM}
      onCancel={importXws.close}
      onOk={importXws.submit}
      open={importXws.isOpen}
      title={IMPORT_XWS}
    >
      <p>{IMPORT_XWS_REPLACES}</p>
      {importXws.error && <Alert message={importXws.error} type="error" />}
      <Input.TextArea
        onChange={(event) => {
          importXws.changeText(event.target.value);
        }}
        placeholder={IMPORT_XWS_PLACEHOLDER}
        rows={10}
        value={importXws.text}
      />
    </Modal>
  );
}
