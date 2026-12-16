# Optional address and place search

Local station, line, and curated destinations work without a key. The optional address form makes one [MapTiler forward geocoding](https://docs.maptiler.com/cloud/api/geocoding/) request only when submitted. There is no public demo fallback, autocomplete against a public server, reverse lookup, or sending GPS coordinates. Results are restricted to an approximate rectangle around the Metro study area in Việt Nam (not a city boundary), checked locally, and capped at five.

Before enabling, confirm the project's [MapTiler Cloud plan and terms](https://www.maptiler.com/terms/cloud/) allow this use. Create a **separate public browser key**, [limit its permitted HTTP origins](https://docs.maptiler.com/guides/developer/credentials/api-key/) to the exact deployed sites you control, and set `MAP_TILER_GEOCODING_PUBLIC_KEY` on the deployment. Run `node scripts/configure-address.cjs` as an optional static build step; setting the environment variable alone does not configure the served HTML. If configuring imagery separately, the build can run both `node scripts/configure-basemap.cjs && node scripts/configure-address.cjs`. Never use a secret/server token or commit generated key-bearing HTML.

The provider receives the query the person explicitly submits and the site origin; the request can be visible to MapTiler and local browser developer tools. Do not encourage entry of sensitive residential details. The adapter does not request GPS, issue background queries, persist results, capture provider errors containing request URLs, or send credentials. The browser request disables HTTP caching, but that does not guarantee what the provider retains. Selecting a result opens Ga gần đây without panning the map or writing the address/point into a shared link, storage, or browser navigation state. The address search form is cleared after selection; close Nearby to remove the pin. Normal stop search is separate and retains its existing sharing behavior.

On the mobile map, **Tìm ga gần điểm đến** opens the destination drawer directly without focusing the input. The verified Landmark 81 shortcut does not need the provider. When a lookup does not match, the manual-pin action stays beside the message. Canceling manual placement returns to the unsent text in that drawer without repeating the request. Successfully placing the pin, closing, or navigating away clears the handoff draft.

Run `node --test tests/metro-address-provider.cjs` for local fixtures. Fixture passing does not establish actual coverage, availability, licensing, or quota. Only after authorized configuration, check from the deployed allowed origin using non-sensitive place names such as Landmark 81 and Dinh Độc Lập; confirm data credits and behavior on errors and offline use.

## Verified landmark and match quality

Landmark 81 is available by its canonical name, the `Landmark81` shorthand,
and the operator's name variants without a MapTiler key or a network request.
Its approximate point and street address come from the
[Marriott property listing](https://www.marriott.com/vi/hotels/sgnak-vinpearl-landmark-81-autograph-collection/overview/);
it is not an entrance or walking route. The precise street-address query
`720A Điện Biên Phủ, phường Thạnh Mỹ Tây` still follows the optional provider
path. Named external matches must support the submitted phrase in the primary
label; civic matches must support the house and street, not just a nearby ward
or number. Some otherwise valid fuzzy matches can therefore be omitted. The
interface distinguishes the source and offers a manual pin if nothing is
confident. After selection, the place and nearest operating station remain
visible above the radius options, with long provider addresses also shown in
full below the radius. The "Đổi điểm" action returns to an empty form; the old place is not reconstructed from share or navigation state.
