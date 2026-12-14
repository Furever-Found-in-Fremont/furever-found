# Furever Found in Fremont

The public website of a small volunteer-run animal rescue. It shows the rescue's Adoptable Animals, which come live from PawPlacer, the rescue's records system.

## Language

**Animal**:
A dog, cat or other creature in the rescue's care. This is the canonical word, in docs and on the site.
_Avoid_: Pet as the main term. Visitor copy may use "pet" now and then so a sentence doesn't repeat "animal", for example a household's other pets. Code names that mirror PawPlacer (`/api/pets`, `pets.list`) keep "pet".

**Adoptable**:
An Animal the site shows to the public. It must be all three: PawPlacer status `available`, marked `show_public`, and not a sample record.
_Avoid_: Available (PawPlacer's status alone), listed, public

**PawPlacer**:
The rescue's records system and the single source of truth for Animals.
_Avoid_: the database, the backend
