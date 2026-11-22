# Private Foundry roster deployment

The signed-in directory uses the private roster when one has been imported. The public showcase serves fictional demo data.

1. Open the Foundry project in Lovable. In the connected Lovable Cloud SQL editor, apply private-roster-storage.sql.
2. Sign in to the app with an existing Foundry administrator account. Open /directory and use **Import private roster JSON** to select the local file named **Foundry Members - Lovable private import.json**. Select **Import private roster**. The file includes the roster, photos, and phone numbering regions. It belongs in the private storage bucket, outside GitHub and the public assets folder.
3. Open /directory as an approved member and check roster search, the map, and a member profile. Open the public showcase signed out and verify it displays demo data. Verify that a signed-in account with pending membership cannot retrieve the private roster.
4. Publish from Lovable after checking the preview.

The phone map represents numbering regions. San Francisco is the anchor. Member residence and nationality are separate, self-reported fields.
