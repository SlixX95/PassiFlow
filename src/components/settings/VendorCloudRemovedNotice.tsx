import { useTranslation } from "react-i18next";
import { VENDOR_CLOUD_REMOVED_KEY } from "../../services/ai/vendorCloudRemoved";

/** Shown while a saved OpenWhispr Cloud selection waits for the user to pick another option. */
export function VendorCloudRemovedNotice() {
  const { t } = useTranslation();
  return (
    <p role="status" className="text-sm text-secondary">
      {t(VENDOR_CLOUD_REMOVED_KEY)}
    </p>
  );
}
