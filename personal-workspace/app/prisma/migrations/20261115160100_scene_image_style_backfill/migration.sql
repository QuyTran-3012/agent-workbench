-- Ảnh có sẵn tạo trước tính năng style: coi như tạo không style (ảnh tải lên cũng bị tính vậy, chấp nhận).
UPDATE "studio_scenes" SET "image_style_key" = '' WHERE "image_asset_id" IS NOT NULL AND "image_style_key" IS NULL;
