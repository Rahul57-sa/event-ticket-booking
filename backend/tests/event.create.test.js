describe('custom event code (optional)', () => {
    it('uses a code sent by the admin, converted to capitals', async () => {
      const token = await tokenFor('admin');
      const res = await postEvent(token, validEvent({ eventCode: 'summer-01' }));

      expect(res.status).toBe(201);
      expect(res.body.event.eventCode).toBe('SUMMER-01');
    });

    it('rejects a duplicate custom code with 409 and a clear message', async () => {
      const token = await tokenFor('admin');
      await postEvent(token, validEvent({ eventCode: 'SUMMER-01' }));
      const res = await postEvent(token, validEvent({ eventCode: 'SUMMER-01' }));

      expect(res.status).toBe(409);
      expect(res.body.message).toBe('Event code already exists');
      expect(await countEvents()).toBe(1);
    });

    it('treats a code in a different letter case as a duplicate', async () => {
      const token = await tokenFor('admin');
      await postEvent(token, validEvent({ eventCode: 'SUMMER-01' }));
      const res = await postEvent(token, validEvent({ eventCode: 'summer-01' }));

      expect(res.status).toBe(409);
    });

    it('rejects a custom code that matches an already generated code', async () => {
      const token = await tokenFor('admin');
      await postEvent(token, validEvent()); // gets ROCCON001
      const res = await postEvent(token, validEvent({ eventCode: 'roccon001' }));

      expect(res.status).toBe(409);
    });

    it('does not use up a number when the admin supplies the code', async () => {
      const token = await tokenFor('admin');
      await postEvent(token, validEvent({ eventCode: 'SUMMER-01' }));
      const res = await postEvent(token, validEvent());

      expect(res.body.event.eventCode).toBe('ROCCON001');
    });

    it('skips a generated code that an admin already took by hand', async () => {
      const token = await tokenFor('admin');
      await postEvent(token, validEvent({ eventCode: 'ROCCON001' }));
      const res = await postEvent(token, validEvent());

      expect(res.body.event.eventCode).toBe('ROCCON002');
    });

    it.each(['', '   ', 'bad code!', 'X'.repeat(21)])(
      'rejects the invalid custom code "%s"',
      async (badCode) => {
        const token = await tokenFor('admin');
        const res = await postEvent(token, validEvent({ eventCode: badCode }));

        expect(res.status).toBe(400);
        expect(await countEvents()).toBe(0);
      }
    );
  });