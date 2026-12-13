import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { DeleteObjectCommand, PutObjectCommand, type S3Client } from "@aws-sdk/client-s3";
import { createFileStorage, createR2Client } from "./file-storage";

// Fake account details. Making a link only signs it on this computer, so nothing reaches Cloudflare.
function makeClient() {
  return createR2Client({
    endpoint: "https://test-account.r2.cloudflarestorage.com",
    accessKeyId: "test-key-id",
    secretAccessKey: "test-secret",
  });
}

// Replaces the client's network call with one that only records what would have been sent
function recordSentCommands(s3Client: S3Client) {
  const sent: unknown[] = [];
  const fakeSend = async (command: unknown) => {
    sent.push(command);
    return {};
  };
  s3Client.send = fakeSend as unknown as S3Client["send"];
  return sent;
}

describe("file storage", () => {
  it("saves a file in the bucket with its content type", async () => {
    const fakeClient = makeClient();
    const sent = recordSentCommands(fakeClient);
    await createFileStorage(fakeClient, "krvilla").saveFile("tenancies/t1/photo-abc.jpg", Buffer.from("x"), "image/jpeg");

    const command = sent[0];
    assert.ok(command instanceof PutObjectCommand);
    assert.equal(command.input.Bucket, "krvilla");
    assert.equal(command.input.Key, "tenancies/t1/photo-abc.jpg");
    assert.equal(command.input.ContentType, "image/jpeg");
  });

  it("deletes a file from the bucket", async () => {
    const fakeClient = makeClient();
    const sent = recordSentCommands(fakeClient);
    await createFileStorage(fakeClient, "krvilla").deleteFile("tenancies/t1/photo-abc.jpg");

    const command = sent[0];
    assert.ok(command instanceof DeleteObjectCommand);
    assert.equal(command.input.Key, "tenancies/t1/photo-abc.jpg");
  });

  it("makes a view link that works for 5 minutes", async () => {
    const link = new URL(await createFileStorage(makeClient(), "krvilla").createViewLink("tenancies/t1/nid-front-abc.jpg"));

    assert.ok(link.pathname.endsWith("/tenancies/t1/nid-front-abc.jpg"));
    assert.equal(link.searchParams.get("X-Amz-Expires"), "300");
    assert.equal(link.searchParams.get("response-content-disposition"), "inline");
    // A browser cannot send this extra check, so it must not be part of the link
    assert.equal(link.searchParams.get("x-amz-checksum-mode"), null);
  });

  it("makes a download link that saves the file under a clear name", async () => {
    const storage = createFileStorage(makeClient(), "krvilla");
    const link = new URL(await storage.createDownloadLink("tenancies/t1/nid-front-abc.jpg", "2A-rina-nid-front.jpg"));

    assert.equal(link.searchParams.get("X-Amz-Expires"), "300");
    assert.equal(link.searchParams.get("response-content-disposition"), 'attachment; filename="2A-rina-nid-front.jpg"');
  });
});
