import type { PlaceInput } from '../schema.ts';
import ironRow from '../../../models/places/iron_row.json' with { type: 'json' };
import laurelDrive from '../../../models/places/laurel_drive.json' with { type: 'json' };
import manorDining from '../../../models/places/manor_dining.json' with { type: 'json' };
import principalOffice from '../../../models/places/principal_office.json' with { type: 'json' };
import schoolCafeteria from '../../../models/places/school_cafeteria.json' with { type: 'json' };
import sunspireMarket from '../../../models/places/sunspire_market.json' with { type: 'json' };

// Places delivered as files in models/places. The registry checks them like any other.
export const delivered = [ironRow, laurelDrive, manorDining, principalOffice, schoolCafeteria, sunspireMarket].map((f) => f.place as unknown as PlaceInput);
